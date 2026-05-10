import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as path from 'path';
import * as fs from 'fs';
import { ExportJob, ExportFormat, ExportJobStatus } from './entities/export-job.entity';
import { ExportRequestDto } from './dto/export-request.dto';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { TestStep } from '../../pipeline/generator/entities/test-step.entity';
import { CsvExportAdapter } from './adapters/csv-export.adapter';
import { ExcelExportAdapter } from './adapters/excel-export.adapter';
import { PdfExportAdapter } from './adapters/pdf-export.adapter';
import { ZephyrExportAdapter } from './adapters/zephyr-export.adapter';
import { BaseExportAdapter } from './adapters/base-export.adapter';

/**
 * Export Service
 *
 * Orchestrates the export workflow (per backend.md Section 3.6):
 * 1. Collect test cases (by IDs or filters)
 * 2. Fetch all associated steps
 * 3. Route to the correct adapter (CSV, Excel, PDF)
 * 4. Track export job status
 * 5. Return file for download
 */
@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);
  private readonly adapters: Map<string, BaseExportAdapter>;

  constructor(
    @InjectRepository(ExportJob)
    private readonly exportJobRepository: Repository<ExportJob>,
    @InjectRepository(TestCase)
    private readonly testCaseRepository: Repository<TestCase>,
    @InjectRepository(TestStep)
    private readonly testStepRepository: Repository<TestStep>,
    private readonly csvAdapter: CsvExportAdapter,
    private readonly excelAdapter: ExcelExportAdapter,
    private readonly pdfAdapter: PdfExportAdapter,
    private readonly zephyrAdapter: ZephyrExportAdapter,
  ) {
    this.adapters = new Map<string, BaseExportAdapter>([
      ['csv', csvAdapter],
      ['excel', excelAdapter],
      ['pdf', pdfAdapter],
      ['zephyr', zephyrAdapter],
    ]);
  }

  /**
   * Create and execute an export job.
   */
  async createExport(dto: ExportRequestDto, userId: string): Promise<ExportJob> {
    // Resolve filters — support both nested and legacy flat fields
    const resolvedFilters = {
      testCaseIds: dto.testCaseIds,
      status: dto.filters?.status ?? dto.status,
      priority: dto.filters?.priority,
      testCaseType: dto.filters?.testCaseType,
      module: dto.filters?.module ?? dto.module,
      storyKey: dto.filters?.ticketKey ?? dto.storyKey,
      startDate: dto.filters?.startDate,
      endDate: dto.filters?.endDate,
    };

    // Resolve export name
    const exportName = dto.exportName || this.generateExportName(dto.format, resolvedFilters.module);

    // Create job record
    const job = this.exportJobRepository.create({
      userId,
      format: dto.format,
      status: ExportJobStatus.QUEUED,
      filters: resolvedFilters,
      exportName,
    });

    const savedJob = await this.exportJobRepository.save(job);

    // Execute export (synchronous for Stage 1 — async with BullMQ in Stage 2)
    try {
      savedJob.status = ExportJobStatus.PROCESSING;
      await this.exportJobRepository.save(savedJob);

      const result = await this.executeExport(savedJob, dto, resolvedFilters, exportName);

      savedJob.status = ExportJobStatus.COMPLETED;
      savedJob.filePath = result.filePath;
      savedJob.fileName = result.fileName;
      savedJob.fileSize = result.size;
      savedJob.completedAt = new Date();

      await this.exportJobRepository.save(savedJob);

      this.logger.log(`Export completed: ${savedJob.id} (${dto.format})`);
      return savedJob;
    } catch (error: any) {
      savedJob.status = ExportJobStatus.FAILED;
      savedJob.errorMessage = error.message;
      await this.exportJobRepository.save(savedJob);

      this.logger.error(`Export failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generate a human-readable export name.
   */
  private generateExportName(format: string, module?: string): string {
    const date = new Date().toISOString().slice(0, 10);
    const modulePart = module ? module.toLowerCase().replace(/\s+/g, '-') : 'all';
    return `${modulePart}-${format}-${date}`;
  }

  /**
   * Get export job by ID.
   */
  async getExportJob(id: string): Promise<ExportJob> {
    const job = await this.exportJobRepository.findOne({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Export job ${id} not found`);
    }
    return job;
  }

  /**
   * List export history for a user.
   */
  async getExportHistory(userId: string, page = 1, pageSize = 20) {
    const [data, total] = await this.exportJobRepository.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      data,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /**
   * Get the file path for download.
   */
  async getDownloadPath(id: string, userId: string): Promise<{
    filePath: string;
    fileName: string;
    mimeType: string;
  }> {
    const job = await this.getExportJob(id);

    if (job.userId !== userId) {
      throw new BadRequestException('You can only download your own exports');
    }
    if (job.status !== ExportJobStatus.COMPLETED || !job.filePath) {
      throw new BadRequestException('Export is not ready for download');
    }

    // Verify file exists on disk
    if (!fs.existsSync(job.filePath)) {
      throw new NotFoundException('Export file not found on disk. It may have been cleaned up.');
    }

    const adapter = this.adapters.get(job.format);
    return {
      filePath: job.filePath,
      fileName: job.fileName || `export.${adapter?.fileExtension || 'csv'}`,
      mimeType: adapter?.mimeType || 'application/octet-stream',
    };
  }

  /**
   * Get export preview (live record count and size estimate).
   */
  async getExportPreview(filters: Record<string, string | undefined>, format: string) {
    const testCases = await this.collectTestCasesFromFilters(filters);
    const count = testCases.length;

    // Estimate size per format
    const sizeEstimates: Record<string, number> = {
      csv: count * 500,      // ~500 bytes per test case row
      excel: count * 800,    // ~800 bytes per test case
      pdf: count * 1200,     // ~1200 bytes per test case
      zephyr: count * 600,   // ~600 bytes per test case JSON
    };

    const estimatedBytes = sizeEstimates[format] || count * 500;
    const estimatedSize = this.formatBytes(estimatedBytes);

    // Estimate time (rough: ~100 records/sec for CSV, slower for others)
    const ratesPerSec: Record<string, number> = { csv: 200, excel: 100, pdf: 50, zephyr: 150 };
    const rate = ratesPerSec[format] || 100;
    const estimatedSeconds = Math.max(1, Math.ceil(count / rate));
    const estimatedTime = estimatedSeconds < 60
      ? `${estimatedSeconds} sec`
      : `${Math.ceil(estimatedSeconds / 60)}-${Math.ceil(estimatedSeconds / 60) + 1} min`;

    return { records: count, estimatedSize, estimatedTime };
  }

  /**
   * Get distinct modules from test cases.
   */
  async getModules(): Promise<string[]> {
    const result = await this.testCaseRepository
      .createQueryBuilder('tc')
      .select('DISTINCT tc.module', 'module')
      .where('tc.module IS NOT NULL')
      .andWhere("tc.module != ''")
      .orderBy('tc.module', 'ASC')
      .getRawMany();

    return result.map((r) => r.module);
  }

  /**
   * Delete an export job and its file.
   */
  async deleteExport(id: string, userId: string): Promise<void> {
    const job = await this.getExportJob(id);

    if (job.userId !== userId) {
      throw new BadRequestException('You can only delete your own exports');
    }

    // Delete file from disk if it exists
    if (job.filePath && fs.existsSync(job.filePath)) {
      fs.unlinkSync(job.filePath);
    }

    await this.exportJobRepository.remove(job);
  }

  // ─── Private Helpers ───────────────────────────────────────

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private async executeExport(
    job: ExportJob,
    dto: ExportRequestDto,
    resolvedFilters: Record<string, any>,
    exportName: string,
  ) {
    // 1. Collect test cases
    const testCases = await this.collectTestCasesFromFilters(resolvedFilters);

    if (testCases.length === 0) {
      throw new BadRequestException('No test cases found matching the specified criteria');
    }

    // Update job with test case count
    job.testCaseCount = testCases.length;
    await this.exportJobRepository.save(job);

    // 2. Fetch steps for each test case
    const testCaseIds = testCases.map((tc) => tc.id);
    const steps = await this.testStepRepository.find({
      where: { testCaseId: In(testCaseIds) },
      order: { stepNumber: 'ASC' },
    });

    // Group steps by test case
    const stepsByTestCase = new Map<string, any[]>();
    for (const step of steps) {
      const existing = stepsByTestCase.get(step.testCaseId) || [];
      existing.push(step);
      stepsByTestCase.set(step.testCaseId, existing);
    }

    const exportData = {
      testCases: testCases.map((tc) => ({
        ...tc,
        steps: stepsByTestCase.get(tc.id) || [],
      })),
    };

    // 3. Route to adapter
    const adapter = this.adapters.get(dto.format);
    if (!adapter) {
      throw new BadRequestException(`Unsupported export format: ${dto.format}`);
    }

    return adapter.export(exportData, {
      outputDir: path.join(process.cwd(), 'exports'),
      exportName,
    });
  }

  private async collectTestCasesFromFilters(filters: Record<string, any>): Promise<TestCase[]> {
    if (filters.testCaseIds && filters.testCaseIds.length > 0) {
      return this.testCaseRepository.find({
        where: { id: In(filters.testCaseIds) },
        order: { testCaseId: 'ASC' },
      });
    }

    const qb = this.testCaseRepository.createQueryBuilder('tc');

    if (filters.status) {
      qb.andWhere('tc.status = :status', { status: filters.status });
    }
    if (filters.priority) {
      qb.andWhere('tc.priority = :priority', { priority: filters.priority });
    }
    if (filters.testCaseType) {
      qb.andWhere('tc.type = :type', { type: filters.testCaseType });
    }
    if (filters.module) {
      qb.andWhere('tc.module = :module', { module: filters.module });
    }
    if (filters.storyKey) {
      // Support comma-separated ticket keys
      const keys = filters.storyKey.split(',').map((k: string) => k.trim()).filter(Boolean);
      if (keys.length === 1) {
        qb.andWhere('tc.traceability_link = :storyKey', { storyKey: keys[0] });
      } else if (keys.length > 1) {
        qb.andWhere('tc.traceability_link IN (:...storyKeys)', { storyKeys: keys });
      }
    }
    if (filters.startDate) {
      qb.andWhere('tc.created_at >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      qb.andWhere('tc.created_at <= :endDate', { endDate: filters.endDate + 'T23:59:59.999Z' });
    }

    return qb.orderBy('tc.test_case_id', 'ASC').getMany();
  }
}
