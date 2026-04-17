/**
 * Export Configuration Component - Allows users to customize which fields to export
 */

import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/utils/cn';

export interface ExportConfig {
  includeSteps: boolean;
  includeMetadata: boolean;
  includeTags: boolean;
  includeCost: boolean;
  includeHistory: boolean;
}

interface ExportConfigurationProps {
  config: ExportConfig;
  onChange: (config: ExportConfig) => void;
}

const CONFIG_OPTIONS = [
  {
    key: 'includeSteps',
    label: 'Test Steps',
    description: 'Include detailed test steps for each test case',
  },
  {
    key: 'includeMetadata',
    label: 'Metadata',
    description: 'Include module, priority, assignee, and status',
  },
  {
    key: 'includeTags',
    label: 'Tags',
    description: 'Include tags and labels assigned to test cases',
  },
  {
    key: 'includeCost',
    label: 'Generation Cost',
    description: 'Include AI token usage and cost information',
  },
  {
    key: 'includeHistory',
    label: 'History',
    description: 'Include generation history and revisions',
  },
];

export function ExportConfiguration({
  config,
  onChange,
}: ExportConfigurationProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const handleToggle = (key: keyof ExportConfig) => {
    onChange({
      ...config,
      [key]: !config[key],
    });
  };

  const selectedCount = Object.values(config).filter(Boolean).length;
  const allSelected = selectedCount === CONFIG_OPTIONS.length;

  const handleSelectAll = () => {
    const newConfig = {} as ExportConfig;
    for (const opt of CONFIG_OPTIONS) {
      (newConfig as any)[opt.key] = true;
    }
    onChange(newConfig);
  };

  const handleDeselectAll = () => {
    const newConfig = {} as ExportConfig;
    for (const opt of CONFIG_OPTIONS) {
      (newConfig as any)[opt.key] = false;
    }
    onChange(newConfig);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CardTitle className="text-base">Export Fields</CardTitle>
            {isExpanded && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={handleSelectAll}
                  className="text-primary hover:underline"
                  type="button"
                >
                  Select All
                </button>
                <span className="text-muted-foreground">|</span>
                <button
                  onClick={handleDeselectAll}
                  className="text-primary hover:underline"
                  type="button"
                >
                  Deselect All
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {selectedCount}/{CONFIG_OPTIONS.length} selected
            </span>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1 hover:bg-muted rounded"
            >
              <ChevronDown
                className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')}
              />
            </button>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="space-y-3 pt-0">
          {CONFIG_OPTIONS.map((option) => (
            <label
              key={option.key}
              className="flex items-start gap-3 rounded-lg border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
            >
              <input
                type="checkbox"
                checked={config[option.key as keyof ExportConfig]}
                onChange={() => handleToggle(option.key as keyof ExportConfig)}
                className="mt-1 h-4 w-4 rounded border-border"
              />
              <div className="flex-1">
                <p className="text-sm font-medium">{option.label}</p>
                <p className="text-xs text-muted-foreground">{option.description}</p>
              </div>
            </label>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
