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
        <h1 className="text-3xl font-bold text-foreground mb-1 tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-base text-muted-foreground font-normal leading-relaxed">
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
            className="h-10 w-10 text-muted-foreground hover:text-foreground hover:bg-muted focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
          >
            <RotateCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        )}
        {onExportClick && (
          <Button
            variant="outline"
            onClick={onExportClick}
            disabled={isExporting}
            className="hidden sm:flex gap-2 h-10 px-4 text-foreground border-border hover:bg-muted hover:border-primary/50 focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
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
          className="h-10 px-4 sm:px-6 bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-sm gap-2 shadow-sm hover:shadow-md focus:outline focus:outline-2 focus:outline-primary focus:outline-offset-0 active:scale-95 transition-all"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Invite User</span>
          <span className="sm:hidden">Invite</span>
        </Button>
      </div>
    </div>
  );
}
