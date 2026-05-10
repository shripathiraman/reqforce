import { Injectable, Logger } from '@nestjs/common';
import { BaseExportAdapter } from './base-export.adapter';
import {
  ExportData,
  ExportResult,
  ExportOptions,
} from '../../../../common/interfaces/export-adapter.interface';
import * as ExcelJS from 'exceljs';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Excel Export Adapter
 *
 * Exports test cases to .xlsx format using ExcelJS (per backend.md Section 3.6).
 * Includes styling, auto-width columns, and a summary sheet.
 */
@Injectable()
export class ExcelExportAdapter extends BaseExportAdapter {
  readonly formatName = 'excel';
  readonly mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  readonly fileExtension = 'xlsx';
  private readonly logger = new Logger(ExcelExportAdapter.name);

  async export(data: ExportData, options: ExportOptions): Promise<ExportResult> {
    const fileName = this.generateFileName('test-cases', options.exportName);
    const outputDir = options.outputDir || path.join(process.cwd(), 'exports');

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, fileName);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AI Test Case Generator';
    workbook.created = new Date();

    // ─── Test Cases Sheet ───────────────────────────────────
    const sheet = workbook.addWorksheet('Test Cases', {
      headerFooter: { firstHeader: 'AI Test Case Generator - Export' },
    });

    // Define columns
    sheet.columns = [
      { header: 'Test Case ID', key: 'testCaseId', width: 20 },
      { header: 'Title', key: 'title', width: 50 },
      { header: 'Module', key: 'module', width: 20 },
      { header: 'Type', key: 'type', width: 15 },
      { header: 'Priority', key: 'priority', width: 12 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Story', key: 'story', width: 15 },
      { header: 'Step #', key: 'stepNumber', width: 8 },
      { header: 'Action', key: 'action', width: 40 },
      { header: 'Input Data', key: 'inputData', width: 30 },
      { header: 'Expected Result', key: 'expectedResult', width: 40 },
      { header: 'Precondition', key: 'precondition', width: 30 },
      { header: 'Tags', key: 'tags', width: 25 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2B579A' },
    };
    headerRow.alignment = { horizontal: 'center' };

    // Add data rows
    for (const tc of data.testCases) {
      const steps = tc.steps || [];

      if (steps.length === 0) {
        sheet.addRow({
          testCaseId: tc.testCaseId,
          title: tc.title,
          module: tc.module || '',
          type: tc.type,
          priority: tc.priority,
          status: tc.status,
          story: tc.traceabilityLink || '',
          stepNumber: '',
          action: '',
          inputData: '',
          expectedResult: '',
          precondition: '',
          tags: (tc.tags || []).join(', '),
        });
      } else {
        for (const step of steps) {
          sheet.addRow({
            testCaseId: tc.testCaseId,
            title: tc.title,
            module: tc.module || '',
            type: tc.type,
            priority: tc.priority,
            status: tc.status,
            story: tc.traceabilityLink || '',
            stepNumber: step.stepNumber,
            action: step.action,
            inputData: step.inputData || '',
            expectedResult: step.expectedResult,
            precondition: step.precondition || '',
            tags: (tc.tags || []).join(', '),
          });
        }
      }
    }

    // Auto-filter
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: sheet.rowCount, column: 13 },
    };

    // ─── Summary Sheet ──────────────────────────────────────
    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 25 },
      { header: 'Value', key: 'value', width: 15 },
    ];

    const summaryHeaderRow = summarySheet.getRow(1);
    summaryHeaderRow.font = { bold: true };

    const totalCases = data.testCases.length;
    const byType: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    for (const tc of data.testCases) {
      byType[tc.type] = (byType[tc.type] || 0) + 1;
      byPriority[tc.priority] = (byPriority[tc.priority] || 0) + 1;
    }

    summarySheet.addRow({ metric: 'Total Test Cases', value: totalCases });
    summarySheet.addRow({ metric: 'Export Date', value: new Date().toISOString() });
    summarySheet.addRow({ metric: '', value: '' });
    summarySheet.addRow({ metric: 'By Type', value: '' });
    for (const [type, count] of Object.entries(byType)) {
      summarySheet.addRow({ metric: `  ${type}`, value: count });
    }
    summarySheet.addRow({ metric: '', value: '' });
    summarySheet.addRow({ metric: 'By Priority', value: '' });
    for (const [priority, count] of Object.entries(byPriority)) {
      summarySheet.addRow({ metric: `  ${priority}`, value: count });
    }

    // Write workbook
    await workbook.xlsx.writeFile(filePath);

    const stats = fs.statSync(filePath);
    this.logger.log(`Excel export complete: ${fileName} (${totalCases} test cases)`);

    return {
      filePath,
      fileName,
      mimeType: this.mimeType,
      size: stats.size,
    };
  }
}
