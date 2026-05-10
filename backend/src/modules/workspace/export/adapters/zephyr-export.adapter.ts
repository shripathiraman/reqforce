import { Injectable, Logger } from '@nestjs/common';
import { BaseExportAdapter } from './base-export.adapter';
import {
  ExportData,
  ExportResult,
  ExportOptions,
} from '../../../../common/interfaces/export-adapter.interface';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Zephyr/Xray JSON Export Adapter
 *
 * Exports test cases in Zephyr Scale-compatible JSON format
 * for import into Jira Zephyr or Xray test management tools.
 */
@Injectable()
export class ZephyrExportAdapter extends BaseExportAdapter {
  readonly formatName = 'zephyr';
  readonly mimeType = 'application/json';
  readonly fileExtension = 'json';
  private readonly logger = new Logger(ZephyrExportAdapter.name);

  async export(data: ExportData, options: ExportOptions): Promise<ExportResult> {
    const fileName = this.generateFileName('test-cases', options.exportName);
    const outputDir = options.outputDir || path.join(process.cwd(), 'exports');

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, fileName);

    const zephyrTestCases = data.testCases.map((tc) => ({
      name: tc.title,
      objective: tc.title,
      precondition: tc.steps?.[0]?.precondition || '',
      folder: tc.module ? `/${tc.module}` : '/Imported',
      status: this.mapStatus(tc.status),
      priority: this.mapPriority(tc.priority),
      labels: tc.tags || [],
      customFields: {
        testCaseId: tc.testCaseId,
        traceabilityLink: tc.traceabilityLink || '',
        type: tc.type,
      },
      testScript: {
        type: 'STEP_BY_STEP',
        steps: (tc.steps || []).map((step: any) => ({
          description: step.action,
          testData: step.inputData || '',
          expectedResult: step.expectedResult,
        })),
      },
    }));

    const output = {
      version: 1,
      exportedAt: new Date().toISOString(),
      source: 'ReqForge',
      testCases: zephyrTestCases,
    };

    const content = JSON.stringify(output, null, 2);
    fs.writeFileSync(filePath, content, 'utf-8');

    this.logger.log(`Zephyr export complete: ${fileName} (${data.testCases.length} test cases)`);

    return {
      filePath,
      fileName,
      mimeType: this.mimeType,
      size: Buffer.byteLength(content, 'utf-8'),
    };
  }

  private mapStatus(status: string): string {
    const statusMap: Record<string, string> = {
      pending_review: 'Draft',
      approved: 'Approved',
      rejected: 'Deprecated',
      archived: 'Deprecated',
    };
    return statusMap[status] || 'Draft';
  }

  private mapPriority(priority: string): string {
    const priorityMap: Record<string, string> = {
      high: 'High',
      medium: 'Normal',
      low: 'Low',
    };
    return priorityMap[priority] || 'Normal';
  }
}
