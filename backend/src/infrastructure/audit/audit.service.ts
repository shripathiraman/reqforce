import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AuditLog,
  AuditActionType,
  AuditEntityType,
} from './entities/audit-log.entity';

/**
 * Audit Service
 *
 * Records immutable audit entries for every user action
 * (per backend.md Section 4.3, Step 3).
 *
 * All records are append-only — no updates, no deletes.
 */
export interface AuditEntry {
  userId: string;
  userName: string;
  userRole: string;
  actionType: AuditActionType;
  entityType: AuditEntityType;
  entityId?: string;
  beforeSnapshot?: Record<string, any>;
  afterSnapshot?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditFiltersAdvanced {
  userId?: string;
  userRole?: string;
  actionType?: AuditActionType;
  entityType?: AuditEntityType | string;
  entityId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  /**
   * Record an audit log entry.
   */
  async log(entry: AuditEntry): Promise<AuditLog> {
    const auditLog = this.auditLogRepository.create({
      userId: entry.userId,
      userName: entry.userName,
      userRole: entry.userRole,
      actionType: entry.actionType,
      entityType: entry.entityType,
      entityId: entry.entityId || null,
      beforeSnapshot: entry.beforeSnapshot || null,
      afterSnapshot: entry.afterSnapshot || null,
      ipAddress: entry.ipAddress || null,
      userAgent: entry.userAgent || null,
    });

    const saved = await this.auditLogRepository.save(auditLog);

    this.logger.debug({
      message: 'Audit log recorded',
      action: entry.actionType,
      entity: entry.entityType,
      entityId: entry.entityId,
      userId: entry.userId,
    });

    return saved;
  }

  /**
   * Query audit logs with filters and pagination.
   */
  async findAll(filters: {
    userId?: string;
    actionType?: AuditActionType;
    entityType?: AuditEntityType;
    entityId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const qb = this.auditLogRepository.createQueryBuilder('a');

    if (filters.userId) {
      qb.andWhere('a.user_id = :userId', { userId: filters.userId });
    }
    if (filters.actionType) {
      qb.andWhere('a.action_type = :actionType', { actionType: filters.actionType });
    }
    if (filters.entityType) {
      qb.andWhere('a.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) {
      qb.andWhere('a.entity_id = :entityId', { entityId: filters.entityId });
    }

    const page = filters.page || 1;
    const pageSize = filters.pageSize || 50;

    qb.orderBy('a.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /**
   * Advanced query with date ranges, search, role filters, and sorting.
   */
  async findAllAdvanced(filters: AuditFiltersAdvanced) {
    const qb = this.auditLogRepository.createQueryBuilder('a');

    if (filters.userId) {
      qb.andWhere('a.user_id = :userId', { userId: filters.userId });
    }
    if (filters.userRole) {
      qb.andWhere('a.user_role = :userRole', { userRole: filters.userRole });
    }
    if (filters.actionType) {
      qb.andWhere('a.action_type = :actionType', { actionType: filters.actionType });
    }
    if (filters.entityType) {
      if (typeof filters.entityType === 'string' && filters.entityType.includes(',')) {
        const types = filters.entityType.split(',').map((t) => t.trim());
        qb.andWhere('a.entity_type IN (:...types)', { types });
      } else {
        qb.andWhere('a.entity_type = :entityType', { entityType: filters.entityType });
      }
    }
    if (filters.entityId) {
      qb.andWhere('a.entity_id = :entityId', { entityId: filters.entityId });
    }
    if (filters.search) {
      qb.andWhere(
        '(a.entity_id::text ILIKE :search OR a.user_id::text ILIKE :search OR a.ip_address ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters.startDate) {
      qb.andWhere('a.created_at >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      let finalEndDate = filters.endDate;
      if (filters.endDate.length === 10) {
        finalEndDate = `${filters.endDate}T23:59:59.999Z`;
      }
      qb.andWhere('a.created_at <= :endDate', { endDate: finalEndDate });
    }

    // Sorting
    const allowedSortFields: Record<string, string> = {
      createdAt: 'a.created_at',
      actionType: 'a.action_type',
      entityType: 'a.entity_type',
      userRole: 'a.user_role',
    };
    const sortField = allowedSortFields[filters.sortBy || 'createdAt'] || 'a.created_at';
    const sortOrder = filters.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy(sortField, sortOrder);

    const page = filters.page || 1;
    const pageSize = Math.min(filters.pageSize || 25, 100);

    qb.skip((page - 1) * pageSize).take(pageSize);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /**
   * Get a single audit log by ID.
   */
  async findById(id: string): Promise<AuditLog> {
    const log = await this.auditLogRepository.findOne({ where: { id } });
    if (!log) {
      throw new NotFoundException(`Audit log ${id} not found`);
    }
    return log;
  }

  /**
   * Get summary statistics for the audit dashboard.
   * When entityType is provided, all counts are scoped to that entity type.
   * The `configChangesToday` field returns the most meaningful "notable action"
   * for the given entity context (e.g. new users for USER, integrations for SETTINGS).
   */
  async getStats(entityType?: AuditEntityType) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const base = () => {
      const qb = this.auditLogRepository.createQueryBuilder('a');
      if (entityType) {
        if (typeof entityType === 'string' && entityType.includes(',')) {
          const types = entityType.split(',').map((t) => t.trim());
          qb.andWhere('a.entity_type IN (:...types)', { types });
        } else {
          qb.andWhere('a.entity_type = :entityType', { entityType });
        }
      }
      return qb;
    };

    const notableActionByEntity: Partial<Record<AuditEntityType, AuditActionType>> = {
      [AuditEntityType.USER]: AuditActionType.USER_CREATE,
      [AuditEntityType.SETTINGS]: AuditActionType.INTEGRATION_CONNECTED,
      [AuditEntityType.EXPORT]: AuditActionType.EXPORT,
      [AuditEntityType.TEMPLATE]: AuditActionType.TEMPLATE_CREATE,
      [AuditEntityType.SCORING_CONFIG]: AuditActionType.SCORING_CONFIG_UPDATE,
      [AuditEntityType.CONFIGURATION]: AuditActionType.INTEGRATION_CONNECTED,
    };

    const notableAction = entityType
      ? (notableActionByEntity[entityType] ?? AuditActionType.CONFIG_CHANGE)
      : AuditActionType.CONFIG_CHANGE;

    const [totalLogs, todayCount, uniqueUsersResult, notableCount, actionTypes, roles, entities] = await Promise.all([
      base().getCount(),
      base().andWhere('a.created_at >= :todayStart', { todayStart }).getCount(),
      base().select('COUNT(DISTINCT a.user_id)', 'count').getRawOne(),
      base()
        .andWhere('a.action_type = :action', { action: notableAction })
        .andWhere('a.created_at >= :todayStart', { todayStart })
        .getCount(),
      base().select('DISTINCT a.action_type', 'type').getRawMany(),
      base().select('DISTINCT a.user_role', 'role').getRawMany(),
      base().select('DISTINCT a.entity_type', 'type').getRawMany(),
    ]);

    return {
      totalLogs,
      todayActivity: todayCount,
      configChangesToday: notableCount,
      uniqueUsers: parseInt(uniqueUsersResult?.count || '0', 10),
      availableActions: actionTypes.map((a) => a.type),
      availableRoles: roles.map((r) => r.role),
      availableEntityTypes: entities.map((e) => e.type),
    };
  }

  private gte(date: Date) {
    // TypeORM MoreThanOrEqual equivalent for raw usage
    const { MoreThanOrEqual } = require('typeorm');
    return MoreThanOrEqual(date);
  }

  /**
   * Get audit trail for a specific entity.
   */
  async getEntityHistory(entityType: AuditEntityType, entityId: string): Promise<AuditLog[]> {
    return this.auditLogRepository.find({
      where: { entityType, entityId },
      order: { createdAt: 'DESC' },
    });
  }
}
