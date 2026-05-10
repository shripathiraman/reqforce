import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Repository } from 'typeorm';
import { HitlReview, HitlDecision, HitlStatus } from './entities/hitl-review.entity';

@Injectable()
export class HitlService {
  private readonly logger = new Logger(HitlService.name);

  constructor(
    @InjectRepository(HitlReview)
    private readonly hitlRepo: Repository<HitlReview>,
  ) {}

  async listPendingForUser(userId: string, tenantId: string): Promise<HitlReview[]> {
    return this.hitlRepo.find({
      where: {
        assignedTo: userId,
        tenantId,
        status: HitlStatus.PENDING,
      },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async listAllForTenant(tenantId: string, status?: HitlStatus): Promise<HitlReview[]> {
    const where: any = { tenantId };
    if (status) where.status = status;
    return this.hitlRepo.find({ where, order: { createdAt: 'DESC' }, take: 100 });
  }

  async getById(id: string): Promise<HitlReview> {
    const review = await this.hitlRepo.findOne({ where: { id } });
    if (!review) throw new NotFoundException(`HITL review ${id} not found`);
    return review;
  }

  async getStats(tenantId: string): Promise<{
    pending: number;
    resolved: number;
    expired: number;
    avgResolutionHours: number;
  }> {
    const reviews = await this.hitlRepo.find({ where: { tenantId } });

    const pending = reviews.filter(r => r.status === HitlStatus.PENDING).length;
    const resolved = reviews.filter(r => r.status === HitlStatus.RESOLVED).length;
    const expired = reviews.filter(r => r.status === HitlStatus.EXPIRED).length;

    const resolvedWithTime = reviews.filter(r => r.status === HitlStatus.RESOLVED && r.decidedAt);
    const avgMs =
      resolvedWithTime.length > 0
        ? resolvedWithTime.reduce((sum, r) => {
            return sum + (r.decidedAt!.getTime() - r.createdAt.getTime());
          }, 0) / resolvedWithTime.length
        : 0;

    return {
      pending,
      resolved,
      expired,
      avgResolutionHours: Math.round(avgMs / 1000 / 3600 * 10) / 10,
    };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async expireOverdue(): Promise<number> {
    const now = new Date();
    const result = await this.hitlRepo
      .createQueryBuilder()
      .update(HitlReview)
      .set({ status: HitlStatus.EXPIRED })
      .where('status = :status AND expires_at < :now', {
        status: HitlStatus.PENDING,
        now,
      })
      .execute();

    const count = result.affected ?? 0;
    if (count > 0) this.logger.log(`Expired ${count} overdue HITL reviews`);
    return count;
  }
}
