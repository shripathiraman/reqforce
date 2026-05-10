import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { TestCase, TestCaseStatus, TestCasePriority } from '../../pipeline/generator/entities/test-case.entity';
import { TestStep } from '../../pipeline/generator/entities/test-step.entity';
import { TestCaseFilterDto } from './dto/test-case-filter.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { RejectTestCaseDto } from './dto/reject-test-case.dto';
import { BulkActionDto, BulkActionType } from './dto/bulk-action.dto';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { NotificationType } from '../../platform/notifications/entities/notification.entity';

/**
 * Test Cases Service
 *
 * Manages the post-generation review workflow (per backend.md Section 3.5, 4.3):
 * - List/filter/search test cases
 * - Get test case with all steps
 * - Inline editing
 * - Approve / Reject / Regenerate
 * - Bulk actions
 */
@Injectable()
export class TestCasesService {
  private readonly logger = new Logger(TestCasesService.name);

  constructor(
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(TestStep)
    private readonly testStepRepository: Repository<TestStep>,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * List test cases with filtering and pagination.
   */
  async findAll(filters: TestCaseFilterDto) {
    const qb = this.testCaseRepository.createQueryBuilder('tc');

    if (filters.status) {
      qb.andWhere('tc.status = :status', { status: filters.status });
    }
    if (filters.type) {
      qb.andWhere('tc.type = :type', { type: filters.type });
    }
    if (filters.priority) {
      qb.andWhere('tc.priority = :priority', { priority: filters.priority });
    }
    if (filters.module) {
      qb.andWhere('tc.module = :module', { module: filters.module });
    }
    if (filters.storyKey) {
      qb.andWhere('tc.traceability_link = :storyKey', { storyKey: filters.storyKey });
    }
    if (filters.search) {
      qb.andWhere('tc.title ILIKE :search', { search: `%${filters.search}%` });
    }

    const page = filters.page || 1;
    const pageSize = filters.pageSize || 20;

    qb.orderBy('tc.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Get a single test case with all its steps.
   */
  async findById(id: string) {
    const testCase = await this.testCaseRepository.findOne({ where: { id } });
    if (!testCase) {
      throw new NotFoundException(`Test case ${id} not found`);
    }

    const steps = await this.testStepRepository.find({
      where: { testCaseId: id },
      order: { stepNumber: 'ASC' },
    });

    return {
      ...testCase,
      steps: steps ?? [],
      tags: testCase.tags ?? [],
    };
  }

  /**
   * Inline edit a test case (title, steps, priority, module).
   * Status remains "pending_review" after editing.
   */
  async update(id: string, dto: UpdateTestCaseDto) {
    const testCase = await this.testCaseRepository.findOne({ where: { id } });
    if (!testCase) {
      throw new NotFoundException(`Test case ${id} not found`);
    }

    // Update basic fields
    if (dto.title !== undefined) testCase.title = dto.title;
    if (dto.module !== undefined) testCase.module = dto.module;
    if (dto.priority !== undefined) testCase.priority = dto.priority;
    if (dto.tags !== undefined) testCase.tags = dto.tags;

    await this.testCaseRepository.save(testCase);

    // Update steps if provided
    if (dto.steps && dto.steps.length > 0) {
      // Delete existing steps and replace
      await this.testStepRepository.delete({ testCaseId: id });

      for (const stepDto of dto.steps) {
        const step = this.testStepRepository.create({
          testCaseId: id,
          stepNumber: stepDto.stepNumber || 1,
          action: stepDto.action || '',
          inputData: stepDto.inputData || '',
          expectedResult: stepDto.expectedResult || '',
          precondition: stepDto.precondition || '',
        });
        await this.testStepRepository.save(step);
      }
    }

    this.logger.log(`Test case updated: ${testCase.testCaseId}`);
    return this.findById(id);
  }

  /**
   * Approve a test case.
   * Status: pending_review → approved
   */
  async approve(id: string, userId: string) {
    const testCase = await this.testCaseRepository.findOne({ where: { id } });
    if (!testCase) {
      throw new NotFoundException(`Test case ${id} not found`);
    }

    if (testCase.status !== TestCaseStatus.PENDING_REVIEW) {
      throw new BadRequestException(
        `Cannot approve test case with status: ${testCase.status}`,
      );
    }

    testCase.status = TestCaseStatus.APPROVED;
    testCase.approvedAt = new Date();
    testCase.approvedBy = userId;

    await this.testCaseRepository.save(testCase);
    this.logger.log(`Test case approved: ${testCase.testCaseId} by ${userId}`);

    // Send notification to the creator
    if (testCase.createdBy) {
      await this.notificationsService.send(
        testCase.createdBy,
        NotificationType.TEST_CASE_APPROVED,
        `[${testCase.traceabilityLink || 'N/A'}] Test Case Approved`,
        `Your test case ${testCase.testCaseId} has been approved.`,
        { testCaseId: testCase.id, jiraKey: testCase.traceabilityLink },
      );
    }

    return testCase;
  }

  /**
   * Reject a test case with reason.
   * Status: pending_review → rejected
   */
  async reject(id: string, dto: RejectTestCaseDto, userId: string) {
    const testCase = await this.testCaseRepository.findOne({ where: { id } });
    if (!testCase) {
      throw new NotFoundException(`Test case ${id} not found`);
    }

    if (testCase.status !== TestCaseStatus.PENDING_REVIEW) {
      throw new BadRequestException(
        `Cannot reject test case with status: ${testCase.status}`,
      );
    }

    testCase.status = TestCaseStatus.REJECTED;
    testCase.rejectionReason = dto.reason;

    await this.testCaseRepository.save(testCase);
    this.logger.log(`Test case rejected: ${testCase.testCaseId} — ${dto.reason}`);

    // Send notification to the creator
    if (testCase.createdBy) {
      await this.notificationsService.send(
        testCase.createdBy,
        NotificationType.TEST_CASE_REJECTED,
        `[${testCase.traceabilityLink || 'N/A'}] Test Case Rejected`,
        `Your test case ${testCase.testCaseId} was rejected. Reason: ${dto.reason}`,
        { testCaseId: testCase.id, jiraKey: testCase.traceabilityLink, reason: dto.reason },
      );
    }

    return testCase;
  }

  /**
   * Regenerate a test case (archives old, signals for new generation).
   * Status: any → archived (old), new job queued via GeneratorService.
   */
  async regenerate(id: string) {
    const testCase = await this.testCaseRepository.findOne({ where: { id } });
    if (!testCase) {
      throw new NotFoundException(`Test case ${id} not found`);
    }

    // Archive the old test case
    testCase.status = TestCaseStatus.ARCHIVED;
    await this.testCaseRepository.save(testCase);

    this.logger.log(`Test case archived for regeneration: ${testCase.testCaseId}`);

    // Return the ticket ID so the controller/caller can queue a new generation
    return {
      archivedTestCaseId: testCase.id,
      ticketId: testCase.ticketId,
      message: `Test case ${testCase.testCaseId} archived. Queue a new generation for ticket ${testCase.ticketId}.`,
    };
  }

  /**
   * Bulk approve/reject/regenerate.
   */
  async bulkAction(dto: BulkActionDto, userId: string) {
    const results: { id: string; status: string; error?: string }[] = [];

    for (const testCaseId of dto.testCaseIds) {
      try {
        switch (dto.action) {
          case BulkActionType.APPROVE:
            await this.approve(testCaseId, userId);
            results.push({ id: testCaseId, status: 'approved' });
            break;

          case BulkActionType.REJECT:
            if (!dto.reason) {
              throw new BadRequestException('Reason is required for bulk reject');
            }
            await this.reject(testCaseId, { reason: dto.reason }, userId);
            results.push({ id: testCaseId, status: 'rejected' });
            break;

          case BulkActionType.REGENERATE:
            await this.regenerate(testCaseId);
            results.push({ id: testCaseId, status: 'archived_for_regeneration' });
            break;
        }
      } catch (error: any) {
        results.push({ id: testCaseId, status: 'failed', error: error.message });
      }
    }

    const succeeded = results.filter((r) => !r.error).length;
    const failed = results.filter((r) => r.error).length;

    this.logger.log({
      message: `Bulk action "${dto.action}" complete`,
      total: dto.testCaseIds.length,
      succeeded,
      failed,
    });

    return { results, summary: { total: dto.testCaseIds.length, succeeded, failed } };
  }
}
