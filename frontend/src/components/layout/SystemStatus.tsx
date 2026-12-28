import React, { useEffect, useState } from 'react';
import { healthService } from '@/services/health.service';
import type { HealthStatus } from '@/services/health.service';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';

interface SystemStatusProps {
  collapsed?: boolean;
}

export function SystemStatus({ collapsed }: SystemStatusProps) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = async () => {
    try {
      const data = await healthService.getHealth();
      setHealth(data);
    } catch (error) {
      console.error('Failed to fetch health status:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000); // 30s polling
    return () => clearInterval(interval);
  }, []);

  const getStatusColor = (status: 'up' | 'down' | undefined) => {
    if (!status) return 'bg-slate-300 dark:bg-slate-700';
    return status === 'up' 
      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]' 
      : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.4)]';
  };

  if (loading && !health) {
    return (
      <div className={cn("px-4 py-2 flex items-center gap-2", collapsed && "justify-center px-0")}>
        <div className="h-1.5 w-1.5 rounded-full bg-slate-200 animate-pulse" />
        {!collapsed && <div className="h-2 w-12 bg-slate-100 rounded animate-pulse" />}
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className={cn(
        "flex flex-col gap-2 px-3 py-2 pb-4", // Added pb-4 for spacing from browser status bar
        collapsed && "items-center px-0 pb-4"
      )}>
        {/* Backend Status */}
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>
            <div className={cn(
              "flex items-center gap-2 transition-opacity hover:opacity-80 cursor-default",
              collapsed && "justify-center"
            )}>
              <div className={cn(
                "h-1.5 w-1.5 rounded-full shrink-0",
                getStatusColor(
                  !health ? undefined : health.status === 'healthy' || health.status === 'ok' as string ? 'up' : 'down'
                )
              )} />
              {!collapsed && (
                <span className="text-[10px] font-medium tracking-tight text-slate-500 dark:text-slate-400 leading-none">
                  Services
                </span>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent side={collapsed ? "right" : "top"} className="text-[10px] px-2 py-1">
            <p className="font-semibold">
              Backend Services: {health?.status === 'healthy' ? 'Healthy' : health?.status === 'degraded' ? 'Degraded' : 'Issues'}
            </p>
            <p className="text-slate-400 mt-0.5">
              DB: {health?.checks?.database?.status ?? 'unknown'}, Redis: {health?.checks?.redis?.status ?? 'unknown'}
            </p>
          </TooltipContent>
        </Tooltip>

        {/* Evaluation Engine Status */}
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>
            <div className={cn(
              "flex items-center gap-2 transition-opacity hover:opacity-80 cursor-default",
              collapsed && "justify-center"
            )}>
              <div className={cn(
                "h-1.5 w-1.5 rounded-full shrink-0",
                getStatusColor(health?.checks?.deepeval?.status)
              )} />
              {!collapsed && (
                <span className="text-[10px] font-medium tracking-tight text-slate-500 dark:text-slate-400 leading-none">
                  Eval Engine
                </span>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent side={collapsed ? "right" : "top"} className="text-[10px] px-2 py-1">
            <p className="font-semibold">Eval Engine: {health?.checks?.deepeval?.status === 'up' ? 'Online' : 'Offline'}</p>
            <p className="text-slate-400 mt-0.5">{health?.checks?.deepeval?.message || 'Connecting...'}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
