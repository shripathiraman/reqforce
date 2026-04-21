/**
 * Feature Flags Management Component
 */

import { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Search, X } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFeatureFlags } from '@/providers/FeatureFlagsProvider';
import { cn } from '@/utils/cn';

const CATEGORY_COLORS: Record<string, string> = {
  core: 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100',
  optimization: 'bg-purple-100 text-purple-900 dark:bg-purple-900 dark:text-purple-100',
  beta: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900 dark:text-yellow-100',
  experimental: 'bg-red-100 text-red-900 dark:bg-red-900 dark:text-red-100',
};

export function FeatureFlagsManagement() {
  const { flags, setFlag, resetFlags } = useFeatureFlags();
  const [search, setSearch] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    core: true,
    optimization: true,
    beta: true,
    experimental: true,
  });

  const flagsArray = Object.values(flags).sort((a, b) => {
    const categoryOrder = { core: 0, optimization: 1, beta: 2, experimental: 3 };
    return categoryOrder[a.category] - categoryOrder[b.category];
  });

  const groupedFlags = flagsArray.reduce<Record<string, typeof flagsArray>>((acc, flag) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      flag.name.toLowerCase().includes(query) ||
      flag.description.toLowerCase().includes(query) ||
      flag.key.toLowerCase().includes(query) ||
      flag.category.toLowerCase().includes(query);

    if (!matchesSearch) {
      return acc;
    }

    if (!acc[flag.category]) {
      acc[flag.category] = [];
    }
    acc[flag.category].push(flag);
    return acc;
  }, {});

  const categoryOrder: Array<'core' | 'optimization' | 'beta' | 'experimental'> = [
    'core',
    'optimization',
    'beta',
    'experimental',
  ];

  const categoryTitles: Record<string, string> = {
    core: 'Core',
    optimization: 'Optimization',
    beta: 'Beta',
    experimental: 'Experimental',
  };

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9 pr-9"
            placeholder="Search feature flags..."
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={resetFlags}
          className="gap-2 ml-auto"
        >
          <RotateCcw className="h-4 w-4" />
          Reset All
        </Button>
      </div>

      {/* Grouped Feature Flags */}
      <div className="grid gap-4">
        {categoryOrder.map((category) => {
          const categoryFlags = groupedFlags[category] || [];
          if (categoryFlags.length === 0) return null;

          return (
            <Card key={category} className="border-muted">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{categoryTitles[category]}</CardTitle>
                    <Badge variant="secondary">{categoryFlags.length}</Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={expandedCategories[category] ? `Collapse ${categoryTitles[category]}` : `Expand ${categoryTitles[category]}`}
                    onClick={() => toggleCategory(category)}
                  >
                    {expandedCategories[category] ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </CardHeader>

              {expandedCategories[category] && (
                <CardContent className="space-y-3">
                  {categoryFlags.map((flag) => (
                    <Card
                      key={flag.key}
                      className={cn(
                        'transition-colors',
                        flag.enabled
                          ? 'border-green-200 dark:border-green-900'
                          : 'border-gray-200 dark:border-gray-800',
                      )}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-base">{flag.name}</CardTitle>
                              <Badge className={CATEGORY_COLORS[flag.category]}>
                                {flag.category}
                              </Badge>
                            </div>
                            <CardDescription className="mt-1">{flag.description}</CardDescription>
                          </div>
                          <button
                            onClick={() => setFlag(flag.key, !flag.enabled)}
                            aria-label={`${flag.enabled ? 'Disable' : 'Enable'} ${flag.name}`}
                            className={cn(
                              'group relative inline-flex h-8 w-14 flex-shrink-0 items-center rounded-full border p-1 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2',
                              flag.enabled
                                ? 'border-emerald-400 bg-emerald-500/90 shadow-[0_0_0_3px_rgba(16,185,129,0.15)] focus:ring-emerald-500'
                                : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700 focus:ring-slate-500',
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none absolute left-1 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[10px] font-bold shadow-lg ring-1 ring-black/5 transition-transform duration-200 ease-out',
                                flag.enabled
                                  ? 'translate-x-6 text-emerald-600'
                                  : 'translate-x-0 text-slate-500',
                              )}
                            >
                              {flag.enabled ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        </div>
                      </CardHeader>

                      {flag.rollout !== undefined && flag.rollout < 100 && (
                        <CardContent className="pt-0">
                          <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                            <div className="h-2 w-12 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-primary transition-all"
                                style={{ width: `${flag.rollout}%` }}
                              />
                            </div>
                            <span>{flag.rollout}% rollout</span>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
