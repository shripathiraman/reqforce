import React from 'react';
import { Button } from '@/components/ui/button';
import { Download, Plus, RotateCw, Loader2 } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onInviteClick: () => void;
  onExportClick?: () => void;
  onRefreshClick?: () => void;
  isLoading?: boolean;
  isExporting?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  onInviteClick,
  onExportClick,
  onRefreshClick,
  isLoading = false,
  isExporting = false,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
      {/* Left section: title and subtitle */}
      <div className="flex-1">
        <h1 className="text-3xl font-bold text-neutral-900 mb-1 tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-base text-neutral-600 font-normal leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {/* Right section: action buttons */}
      <div className="flex items-center gap-2 sm:gap-3">
        {onRefreshClick && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefreshClick}
            disabled={isLoading}
            title="Refresh users"
            aria-label="Refresh users"
            className="h-10 w-10 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
          >
            <RotateCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        )}
        {onExportClick && (
          <Button
            variant="outline"
            onClick={onExportClick}
            disabled={isExporting}
            className="hidden sm:flex gap-2 h-10 px-4 text-neutral-700 border-neutral-200 hover:bg-neutral-50 hover:border-neutral-300 focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span className="text-sm font-medium">Export</span>
          </Button>
        )}
        <Button
          onClick={onInviteClick}
          className="h-10 px-4 sm:px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm gap-2 shadow-sm hover:shadow-md focus:outline focus:outline-2 focus:outline-blue-500 focus:outline-offset-0 active:scale-95 transition-all"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Invite User</span>
          <span className="sm:hidden">Invite</span>
        </Button>
      </div>
    </div>
  );
}
