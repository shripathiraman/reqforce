/**
 * Feature Flags Management Component
 */

import { useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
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
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const flagsArray = Object.values(flags).sort((a, b) => {
    const categoryOrder = { core: 0, optimization: 1, beta: 2, experimental: 3 };
    return categoryOrder[a.category] - categoryOrder[b.category];
  });

  const categories = [...new Set(flagsArray.map((f) => f.category))];

  const filteredFlags = flagsArray.filter((flag) => {
    const matchesSearch = !search || flag.name.toLowerCase().includes(search.toLowerCase()) || flag.description.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !categoryFilter || flag.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-4">
      {/* Search and Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search flags..."
            className="pl-9 h-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5">
          <Button
            variant={categoryFilter === null ? 'default' : 'outline'}
            size="sm"
            onClick={() => setCategoryFilter(null)}
          >
            All
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat}
              variant={categoryFilter === cat ? 'default' : 'outline'}
              size="sm"
              onClick={() => setCategoryFilter(categoryFilter === cat ? null : cat)}
              className="capitalize"
            >
              {cat}
            </Button>
          ))}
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

      {/* Feature Flags Grid */}
      <div className="grid gap-4">
        {filteredFlags.length === 0 ? (
          <p className="text-center py-8 text-sm text-muted-foreground">No flags match your search.</p>
        ) : filteredFlags.map((flag) => (
          <Card key={flag.key} className={cn(
            'transition-colors',
            flag.enabled ? 'border-green-200 dark:border-green-900' : 'border-gray-200 dark:border-gray-800'
          )}>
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
                  className={cn(
                    'relative inline-flex h-8 w-14 flex-shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2',
                    flag.enabled
                      ? 'bg-green-600 focus:ring-green-500'
                      : 'bg-gray-300 focus:ring-gray-500 dark:bg-gray-600'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow transition duration-200 ease-in-out',
                      flag.enabled ? 'translate-x-7' : 'translate-x-0'
                    )}
                  />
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
      </div>

      {/* Info */}
      <Card className="bg-muted/50 border-muted">
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">
            <strong>Note:</strong> Feature flags are stored locally in your browser. Changes will be reflected immediately for your session. To deploy feature flags across your organization, use environment variables or a feature flag service.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
