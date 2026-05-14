import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  HttpException,
} from '@nestjs/common';
import { Observable, tap, from, switchMap } from 'rxjs';
import { DataSource } from 'typeorm';
import { AuditService } from './audit.service';
import { AuditActionType, AuditEntityType } from './entities/audit-log.entity';

/**
 * Audit Interceptor
 *
 * Auto-captures user actions via NestJS interceptor (per backend.md Section 2).
 * Applied to specific routes that need audit logging.
 *
 * Extracts action context from:
 * - Request method + URL → determine action type
 * - Request user → userId, userRole
 * - Request IP and User-Agent headers
 *
 * Usage:
 *   @UseInterceptors(AuditInterceptor)
 *   @Post(':id/approve')
 *   approve() { ... }
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, ip, headers, user, body, params } = request;

    const upperMethod = method?.toUpperCase() || '';
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(upperMethod)) {
      return next.handle();
    }

    const userAgent = headers['user-agent'] || null;
    const userId = user?.sub || 'system';
    const userName = user?.name || 'System';
    const userRole = user?.role || 'unknown';

    // Determine action type from route
    const actionType = this.inferActionType(method, url);
    const entityInfo = this.inferEntityInfo(url, params, body);

    // Use RxJS to fetch beforeSnapshot before handling the request
    return from(this.fetchBeforeSnapshot(entityInfo, upperMethod)).pipe(
      switchMap((beforeSnapshot) => {
        return next.handle().pipe(
          tap({
            next: async (responseData) => {
              try {
                const entityId =
                  entityInfo.entityId ||
                  responseData?.id ||
                  responseData?.testCaseId ||
                  responseData?.jobId ||
                  (responseData?.jobs && responseData.jobs[0]?.jobId);

                // First-time config creation via PATCH should be logged as NEW, not EDIT
                const finalActionType =
                  entityInfo.entityType === AuditEntityType.CONFIGURATION &&
                  !beforeSnapshot &&
                  (actionType === AuditActionType.EDIT || actionType === AuditActionType.CONFIG_CHANGE)
                    ? AuditActionType.NEW
                    : actionType;

                await this.auditService.log({
                  userId,
                  userName,
                  userRole,
                  actionType: finalActionType,
                  entityType: entityInfo.entityType,
                  entityId: entityId ? String(entityId) : undefined,
                  beforeSnapshot: beforeSnapshot || undefined,
                  afterSnapshot: this.sanitizeSnapshot(responseData) || undefined,
                  ipAddress: ip,
                  userAgent,
                });
              } catch (error: any) {
                // Don't fail the request if audit logging fails
                this.logger.error(`Audit log failed: ${error.message}`);
              }
            },
            error: async (err) => {
              try {
                const errorResponse =
                  err instanceof HttpException
                    ? err.getResponse()
                    : { message: err.message };
                await this.auditService.log({
                  userId,
                  userName,
                  userRole,
                  actionType,
                  entityType: entityInfo.entityType,
                  entityId: entityInfo.entityId,
                  beforeSnapshot: beforeSnapshot || undefined,
                  afterSnapshot:
                    this.sanitizeSnapshot(errorResponse) || undefined,
                  ipAddress: ip,
                  userAgent,
                });
              } catch (error: any) {
                this.logger.error(`Audit log (error) failed: ${error.message}`);
              }
            },
          }),
        );
      }),
    );
  }

  private async fetchBeforeSnapshot(
    entityInfo: { entityType: AuditEntityType; entityId?: string },
    method: string,
  ): Promise<any> {
    // Only fetch for modifications/deletions of configurations
    if (
      entityInfo.entityType === AuditEntityType.CONFIGURATION &&
      ['PATCH', 'PUT', 'DELETE'].includes(method)
    ) {
      const configKey = this.mapToConfigKey(entityInfo.entityId);
      if (configKey) {
        try {
          const result = await this.dataSource.query(
            'SELECT value FROM app_configs WHERE key = $1',
            [configKey],
          );
          return result[0]?.value || null;
        } catch (err: any) {
          this.logger.warn(
            `Failed to fetch beforeSnapshot for ${configKey}: ${err.message}`,
          );
        }
      }
    }
    return null;
  }

  private mapToConfigKey(settingId?: string): string | null {
    if (!settingId) return null;
    const mapping: Record<string, string> = {
      'LLM Orchestration': 'llm_settings',
      'Budget': 'budget_settings',
      'Feature Flags': 'feature_flags_settings',
      'Workspace Setting': 'jira_workspace_config',
    };
    return mapping[settingId] || null;
  }

  private inferActionType(method: string, url: string): AuditActionType {
    if (url.includes('/approve')) return AuditActionType.APPROVE;
    if (url.includes('/reject')) return AuditActionType.REJECT;
    if (url.includes('/regenerate')) return AuditActionType.REGENERATE;
    if (url.includes('/export')) return AuditActionType.EXPORT;
    if (url.includes('/login')) return AuditActionType.LOGIN;
    if (url.includes('/generation')) return AuditActionType.GENERATE;
    if (url.includes('/settings')) {
      if (method === 'DELETE' || url.includes('/reset')) return AuditActionType.DELETE;
      if (method === 'POST' && !url.includes('/test-')) return AuditActionType.NEW;
      if (method === 'PATCH' || method === 'PUT') return AuditActionType.EDIT;
      return AuditActionType.CONFIG_CHANGE;
    }
    if (url.includes('/users') && method === 'POST') return AuditActionType.USER_CREATE;
    if (url.includes('/users') && method === 'PATCH') return AuditActionType.USER_UPDATE;
    if (url.includes('/templates')) {
      if (method === 'POST') return AuditActionType.TEMPLATE_CREATE;
      if (method === 'PUT' || method === 'PATCH') return AuditActionType.TEMPLATE_UPDATE;
      if (method === 'DELETE') return AuditActionType.TEMPLATE_DELETE;
    }
    if (url.includes('/scoring-config')) {
      if (url.includes('/rollback')) return AuditActionType.SCORING_CONFIG_ROLLBACK;
      return AuditActionType.SCORING_CONFIG_UPDATE;
    }
    if (url.includes('/parser')) return AuditActionType.PARSE;
    return AuditActionType.EDIT;
  }

  private inferEntityInfo(url: string, params: any, body?: any): {
    entityType: AuditEntityType;
    entityId?: string;
  } {
    const id = params?.id || body?.id || body?.testCaseId || body?.jobId;
    if (url.includes('/test-cases')) {
      return { entityType: AuditEntityType.TEST_CASE, entityId: id };
    }
    if (url.includes('/jira')) {
      return { entityType: AuditEntityType.JIRA_TICKET, entityId: id };
    }
    if (url.includes('/users')) {
      return { entityType: AuditEntityType.USER, entityId: id };
    }
    if (url.includes('/settings')) {
      let settingId = 'General Settings';
      if (url.includes('/llm')) settingId = 'LLM Orchestration';
      if (url.includes('/budget')) settingId = 'Budget';
      if (url.includes('/feature-flags')) settingId = 'Feature Flags';
      if (url.includes('/jira')) settingId = 'Workspace Setting';
      return { entityType: AuditEntityType.CONFIGURATION, entityId: settingId };
    }
    if (url.includes('/export')) {
      return { entityType: AuditEntityType.EXPORT, entityId: id };
    }
    if (url.includes('/generation')) {
      return { entityType: AuditEntityType.JIRA_TICKET, entityId: id };
    }
    if (url.includes('/parser')) {
      return { entityType: AuditEntityType.JIRA_TICKET, entityId: id };
    }
    if (url.includes('/templates')) {
      return { entityType: AuditEntityType.TEMPLATE, entityId: id };
    }
    if (url.includes('/scoring-config')) {
      return { entityType: AuditEntityType.SCORING_CONFIG, entityId: id };
    }
    return { entityType: AuditEntityType.SETTINGS };
  }

  private sanitizeSnapshot(data: any): Record<string, any> | null {
    if (!data || typeof data !== 'object') return null;
    const sanitized = { ...data };
    // Remove sensitive fields
    delete sanitized.passwordHash;
    delete sanitized.jiraApiTokenEncrypted;
    delete sanitized.refreshToken;
    delete sanitized.accessToken;
    return sanitized;
  }
}
