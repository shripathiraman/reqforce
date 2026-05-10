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
 * CSV Export Adapter
 *
 * Exports test cases to CSV format (per backend.md Section 3.6).
 */
@Injectable()
export class CsvExportAdapter extends BaseExportAdapter {
  readonly formatName = 'csv';
  readonly mimeType = 'text/csv';
  readonly fileExtension = 'csv';
  private readonly logger = new Logger(CsvExportAdapter.name);

  async export(data: ExportData, options: ExportOptions): Promise<ExportResult> {
    const fileName = this.generateFileName('test-cases', options.exportName);
    const outputDir = options.outputDir || path.join(process.cwd(), 'exports');

    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, fileName);
    const rows: string[] = [];

    // CSV Header
    rows.push([
      'Test Case ID',
      'Title',
      'Module',
      'Type',
      'Priority',
      'Status',
      'Story',
      'Step #',
      'Action',
      'Input Data',
      'Expected Result',
      'Precondition',
      'Tags',
    ].join(','));

    // CSV Body — one row per test step
    for (const tc of data.testCases) {
      const steps = tc.steps || [];

      if (steps.length === 0) {
        rows.push(this.buildCsvRow(tc, null));
      } else {
        for (const step of steps) {
          rows.push(this.buildCsvRow(tc, step));
        }
      }
    }

    const csvContent = rows.join('\n');
    fs.writeFileSync(filePath, csvContent, 'utf-8');

    this.logger.log(`CSV export complete: ${fileName} (${data.testCases.length} test cases)`);

    return {
      filePath,
      fileName,
      mimeType: this.mimeType,
      size: Buffer.byteLength(csvContent, 'utf-8'),
    };
  }

  private buildCsvRow(tc: any, step: any): string {
    const fields = [
      this.escapeCsv(tc.testCaseId),
      this.escapeCsv(tc.title),
      this.escapeCsv(tc.module || ''),
      this.escapeCsv(tc.type),
      this.escapeCsv(tc.priority),
      this.escapeCsv(tc.status),
      this.escapeCsv(tc.traceabilityLink || ''),
      step ? String(step.stepNumber) : '',
      step ? this.escapeCsv(step.action) : '',
      step ? this.escapeCsv(step.inputData || '') : '',
      step ? this.escapeCsv(step.expectedResult) : '',
      step ? this.escapeCsv(step.precondition || '') : '',
      this.escapeCsv((tc.tags || []).join('; ')),
    ];

    return fields.join(',');
  }

  private escapeCsv(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
