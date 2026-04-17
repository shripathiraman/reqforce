/**
 * Test case export related types
 */

export type ExportFormat = 'csv' | 'excel' | 'pdf' | 'zephyr';
export type ExportStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface ExportFilters {
  status?: string;
  priority?: string;
  testCaseType?: string;
  module?: string;
  startDate?: string;
  endDate?: string;
  ticketKey?: string;
}

export interface ExportConfig {
  includeSteps?: boolean;
  includeMetadata?: boolean;
  includeTags?: boolean;
  includeCost?: boolean;
  includeHistory?: boolean;
}

export interface TriggerExportPayload {
  format: ExportFormat;
  testCaseIds?: string[];
  filters?: ExportFilters;
  config?: ExportConfig;
  exportName?: string;
}

export interface ExportPreviewData {
  records: number;
  estimatedSize: string;
  estimatedTime: string;
}

export interface ExportJob {
  id: string;
  userId: string;
  format: ExportFormat;
  status: ExportStatus;
  filters?: Record<string, unknown> | null;
  
  // File info
  fileName?: string;
  filePath?: string | null;
  exportName?: string | null;
  fileSize?: number | null;
  testCaseCount: number;
  
  // Timing
  completedAt?: string;
  
  // Metadata
  createdAt: string;
  errorMessage?: string;
}

export interface ExportHistory {
  data: ExportJob[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
