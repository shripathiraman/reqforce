/**
 * Export Adapter Interface
 *
 * Pluggable export format adapters.
 */

export interface ExportData {
  testCases: any[];
}

export interface ExportOptions {
  outputDir?: string;
  exportName?: string;
  filters?: {
    projectKey?: string;
    status?: string;
    module?: string;
    types?: string[];
  };
  includeSteps?: boolean;
}

export interface ExportResult {
  filePath: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface IExportAdapter {
  readonly formatName: string;
  readonly mimeType: string;
  readonly fileExtension: string;
  export(data: ExportData, options: ExportOptions): Promise<ExportResult>;
}
