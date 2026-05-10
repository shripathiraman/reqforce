import {
  IExportAdapter,
  ExportData,
  ExportResult,
  ExportOptions,
} from '../../../../common/interfaces/export-adapter.interface';

/**
 * Base Export Adapter
 *
 * Abstract base class for pluggable export adapters.
 * Provides common utilities for file name generation and data formatting.
 */
export abstract class BaseExportAdapter implements IExportAdapter {
  abstract readonly formatName: string;
  abstract readonly mimeType: string;
  abstract readonly fileExtension: string;

  abstract export(data: ExportData, options: ExportOptions): Promise<ExportResult>;

  /**
   * Generate a unique file name based on the format and timestamp.
   * If exportName is provided, sanitise it and use as prefix.
   */
  protected generateFileName(prefix: string = 'test-cases', exportName?: string): string {
    if (exportName) {
      const sanitized = exportName
        .replace(/[^a-zA-Z0-9\s-_]/g, '')
        .replace(/\s+/g, '-')
        .toLowerCase()
        .slice(0, 100);
      return `${sanitized}.${this.fileExtension}`;
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return `${prefix}-${timestamp}.${this.fileExtension}`;
  }
}
