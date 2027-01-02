/**
 * Export Preview Component - Shows summary and preview of export
 */

import { CheckCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface ExportPreviewProps {
  format: string;
  estimatedRecords: number;
  estimatedSize: string;
  estimatedTime: string;
  isLoading?: boolean;
  warnings?: string[];
}

const FORMAT_INFO: Record<string, { color: string; description: string }> = {
  csv: {
    color: 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100',
    description: 'Best for data analysis and spreadsheets',
  },
  excel: {
    color: 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100',
    description: 'Excel format with formatting and multiple sheets',
  },
  pdf: {
    color: 'bg-red-100 text-red-900 dark:bg-red-900 dark:text-red-100',
    description: 'Ready-to-share document format',
  },
  zephyr: {
    color: 'bg-purple-100 text-purple-900 dark:bg-purple-900 dark:text-purple-100',
    description: 'Zephyr Scale / Xray compatible JSON for Jira import',
  },
  gherkin: {
    color: 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100',
    description: 'A .feature file for Cucumber and other BDD tools',
  },
};

export function ExportPreview({
  format,
  estimatedRecords,
  estimatedSize,
  estimatedTime,
  isLoading = false,
  warnings = [],
}: ExportPreviewProps) {
  const formatInfo = FORMAT_INFO[format] || FORMAT_INFO.csv;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Export Preview</CardTitle>
          <Badge className={formatInfo.color}>
            {format.toUpperCase()}
          </Badge>
        </div>
        <CardDescription>{formatInfo.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary Stats */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">Records</p>
            <div className="mt-1 flex items-center gap-2">
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <p className="text-xl font-semibold">{estimatedRecords.toLocaleString()}</p>
              )}
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">Est. Size</p>
            <div className="mt-1 flex items-center gap-2">
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <p className="text-xl font-semibold">{estimatedSize}</p>
              )}
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">Est. Time</p>
            <div className="mt-1 flex items-center gap-2">
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <p className="text-xl font-semibold">{estimatedTime}</p>
              )}
            </div>
          </div>
        </div>

        {/* Warnings */}
        {warnings.length > 0 && (
          <div className="space-y-2">
            {warnings.map((warning, idx) => (
              <div
                key={idx}
                className="flex gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 dark:border-yellow-900 dark:bg-yellow-900/20"
              >
                <AlertTriangle className="h-4 w-4 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-yellow-800 dark:text-yellow-200">{warning}</p>
              </div>
            ))}
          </div>
        )}

        {/* Ready Status */}
        {warnings.length === 0 && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-900/20">
            <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-800 dark:text-green-200">
              Ready to export. Click the button below to start.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
