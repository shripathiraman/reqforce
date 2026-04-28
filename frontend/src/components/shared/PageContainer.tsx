import React from 'react';
import { cn } from '../../utils/cn';

interface PageContainerProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  showHeader?: boolean;
}

export function PageContainer({ 
  title, 
  description, 
  children, 
  actions, 
  className,
  showHeader = true,
}: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full max-w-7xl animate-in fade-in duration-300", className)}>
      {showHeader && (
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            {description && (
              <p className="mt-1 text-muted-foreground">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
