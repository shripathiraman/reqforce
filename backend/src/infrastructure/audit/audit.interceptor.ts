import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  HttpException,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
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

  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, ip, headers, user, body, params } = request;

    const userAgent = headers['user-agent'] || null;
    const userId = user?.sub || 'system';
    const userName = user?.name || 'System';
    const userRole = user?.role || 'unknown';

    // Determine action type from route
    const actionType = this.inferActionType(method, url);
    const entityInfo = this.inferEntityInfo(url, params, body);

    return next.handle().pipe(
      tap({
        next: async (responseData) => {
          try {
            const entityId = entityInfo.entityId || 
                             responseData?.id || 
                             responseData?.testCaseId || 
                             responseData?.jobId ||
                             (responseData?.jobs && responseData.jobs[0]?.jobId);

            await this.auditService.log({
              userId,
              userName,
              userRole,
              actionType,
              entityType: entityInfo.entityType,
              entityId: entityId ? String(entityId) : undefined,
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
            const errorResponse = err instanceof HttpException ? err.getResponse() : { message: err.message };
            await this.auditService.log({
              userId,
              userName,
              userRole,
              actionType,
              entityType: entityInfo.entityType,
              entityId: entityInfo.entityId,
              afterSnapshot: this.sanitizeSnapshot(errorResponse) || undefined,
              ipAddress: ip,
              userAgent,
            });
          } catch (error: any) {
            this.logger.error(`Audit log (error) failed: ${error.message}`);
          }
        },
      }),
    );
  }

  private inferActionType(method: string, url: string): AuditActionType {
    if (url.includes('/approve')) return AuditActionType.APPROVE;
    if (url.includes('/reject')) return AuditActionType.REJECT;
    if (url.includes('/regenerate')) return AuditActionType.REGENERATE;
    if (url.includes('/export')) return AuditActionType.EXPORT;
    if (url.includes('/login')) return AuditActionType.LOGIN;
    if (url.includes('/generation')) return AuditActionType.GENERATE;
    if (url.includes('/settings')) return AuditActionType.CONFIG_CHANGE;
    if (url.includes('/users') && method === 'POST') return AuditActionType.USER_CREATE;
    if (url.includes('/users') && method === 'PATCH') return AuditActionType.USER_UPDATE;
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
      return { entityType: AuditEntityType.SETTINGS };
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
