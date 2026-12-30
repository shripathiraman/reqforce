/**
 * Export Job Status Component - Shows detailed export job status with progress
 */

import { Copy, Download, Trash2, RotateCcw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import type { ExportJob } from '@/types/export.types';

interface ExportJobStatusProps {
  job: ExportJob;
  onDownload?: (job: ExportJob) => void;
  onDelete?: (jobId: string) => void;
  onRetry?: (jobId: string) => void;
  isLoading?: boolean;
  isDownloading?: boolean;
}

const STATUS_CONFIG: Record<string, { color: string; label: string; icon: string }> = {
  queued: { color: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900 dark:text-yellow-100', label: 'Queued', icon: '⏳' },
  processing: { color: 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100', label: 'Processing', icon: '⚙️' },
  completed: { color: 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100', label: 'Completed', icon: '✓' },
  failed: { color: 'bg-red-100 text-red-900 dark:bg-red-900 dark:text-red-100', label: 'Failed', icon: '✕' },
};

function formatFileSize(bytes?: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportJobStatus({
  job,
  onDownload,
  onDelete,
  onRetry,
  isLoading = false,
  isDownloading = false,
}: ExportJobStatusProps) {
  const config = STATUS_CONFIG[job.status] || STATUS_CONFIG.queued;
  const isProcessing = job.status === 'processing' || job.status === 'queued';

  // Use exportName as primary label, fall back to fileName
  const displayName = job.exportName
    || (job.fileName && !job.fileName.match(/^[0-9a-f-]{36}/) ? job.fileName : null)
    || `test-cases-${new Date(job.createdAt).toISOString().slice(0, 10)}.${job.format}`;

  const copyJobId = () => {
    navigator.clipboard.writeText(job.id);
    toast.success('Job ID copied');
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">{displayName}</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Copy the job ID"
                onClick={copyJobId}
                className="h-6 w-6 p-0"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
            </p>
          </div>
          <Badge className={config.color}>
            {config.icon} {config.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {/* Details Grid */}
        <div className="grid gap-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Format:</span>
            <span className="font-medium uppercase">{job.format}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Records:</span>
            <span className="font-medium">{job.testCaseCount ?? 0}</span>
          </div>
          {job.fileSize != null && job.fileSize > 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">File Size:</span>
              <span className="font-medium">{formatFileSize(job.fileSize)}</span>
            </div>
          )}
        </div>

        {/* Progress Bar for processing jobs */}
        {isProcessing && (
          <div className="space-y-2">
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary animate-pulse w-2/3" />
            </div>
            <p className="text-xs text-muted-foreground">Processing...</p>
          </div>
        )}

        {/* Error Message */}
        {job.errorMessage && (
          <div className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
            {job.errorMessage}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-2">
          {job.status === 'completed' && onDownload && (
            <Button
              size="sm"
              onClick={() => onDownload(job)}
              disabled={isLoading || isDownloading}
              className="flex-1 sm:flex-none"
            >
              <Download className="mr-1.5 h-4 w-4" />
              {isDownloading ? 'Downloading...' : 'Download'}
            </Button>
          )}
          {job.status === 'failed' && onRetry && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onRetry(job.id)}
              disabled={isLoading}
              className="flex-1 sm:flex-none"
            >
              <RotateCcw className="mr-1.5 h-4 w-4" /> Retry
            </Button>
          )}
          {onDelete && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDelete(job.id)}
              disabled={isLoading || isProcessing}
              className="flex-1 sm:flex-none text-red-700 hover:text-red-800 dark:text-red-400"
            >
              <Trash2 className="mr-1.5 h-4 w-4" /> Delete
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
