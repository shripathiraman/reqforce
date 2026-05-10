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
 * PDF Export Adapter (Stage 2 — Stub)
 *
 * Placeholder for PDF export using pdfmake or puppeteer.
 * Currently generates a simple text-based file.
 *
 * Stage 2 will implement:
 * - pdfmake template with company branding
 * - Table of contents
 * - Test case cards with styled steps
 * - Coverage summary charts
 */
@Injectable()
export class PdfExportAdapter extends BaseExportAdapter {
  readonly formatName = 'pdf';
  readonly mimeType = 'application/pdf';
  readonly fileExtension = 'pdf';
  private readonly logger = new Logger(PdfExportAdapter.name);

  async export(data: ExportData, options: ExportOptions): Promise<ExportResult> {
    const fileName = this.generateFileName('test-cases', options.exportName);
    const outputDir = options.outputDir || path.join(process.cwd(), 'exports');

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, fileName.replace('.pdf', '.txt'));

    // Stage 1: Generate a structured text report
    // Stage 2: Replace with pdfmake-generated PDF
    const lines: string[] = [];
    lines.push('='.repeat(60));
    lines.push('AI TEST CASE GENERATOR — EXPORT REPORT');
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push(`Total Test Cases: ${data.testCases.length}`);
    lines.push('='.repeat(60));
    lines.push('');

    for (const tc of data.testCases) {
      lines.push('-'.repeat(60));
      lines.push(`ID: ${tc.testCaseId}`);
      lines.push(`Title: ${tc.title}`);
      lines.push(`Module: ${tc.module || 'N/A'}`);
      lines.push(`Type: ${tc.type} | Priority: ${tc.priority} | Status: ${tc.status}`);
      lines.push(`Story: ${tc.traceabilityLink || 'N/A'}`);
      lines.push(`Tags: ${(tc.tags || []).join(', ')}`);
      lines.push('');
      lines.push('Steps:');

      const steps = tc.steps || [];
      for (const step of steps) {
        lines.push(`  Step ${step.stepNumber}:`);
        lines.push(`    Action: ${step.action}`);
        lines.push(`    Input: ${step.inputData || 'N/A'}`);
        lines.push(`    Expected: ${step.expectedResult}`);
        if (step.precondition) {
          lines.push(`    Precondition: ${step.precondition}`);
        }
        lines.push('');
      }
    }

    const content = lines.join('\n');
    fs.writeFileSync(filePath, content, 'utf-8');

    this.logger.log(`PDF stub export complete: ${fileName} (${data.testCases.length} test cases)`);

    return {
      filePath,
      fileName,
      mimeType: 'text/plain', // Will be application/pdf in Stage 2
      size: Buffer.byteLength(content, 'utf-8'),
    };
  }
}
