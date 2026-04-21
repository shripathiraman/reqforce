import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { RotateCcw } from 'lucide-react';

interface FilterBarProps {
  onFilterChange: (filters: {
    page: number;
    limit: number;
    startDate?: string;
    endDate?: string;
    provider?: string;
    actionType?: string;
    status?: string;
  }) => void;
  currentFilters: {
    page: number;
    limit: number;
    startDate?: string;
    endDate?: string;
    provider?: string;
    actionType?: string;
    status?: string;
  };
}

export function FilterBar({ onFilterChange, currentFilters }: FilterBarProps) {
  const handleReset = () => {
    onFilterChange({
      page: 1,
      limit: 10,
      startDate: undefined,
      endDate: undefined,
      provider: undefined,
      actionType: undefined,
      status: undefined,
    });
  };

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFilterChange({ ...currentFilters, startDate: e.target.value || undefined, page: 1 });
  };

  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFilterChange({ ...currentFilters, endDate: e.target.value || undefined, page: 1 });
  };

  const handleProviderChange = (value: string) => {
    onFilterChange({
      ...currentFilters,
      provider: value === 'all' ? undefined : value,
      page: 1,
    });
  };

  const handleActionTypeChange = (value: string) => {
    onFilterChange({
      ...currentFilters,
      actionType: value === 'all' ? undefined : value,
      page: 1,
    });
  };

  const handleStatusChange = (value: string) => {
    onFilterChange({
      ...currentFilters,
      status: value === 'all' ? undefined : value,
      page: 1,
    });
  };

  return (
    <Card className="mb-6">
      <CardContent className="pt-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-sm font-medium">Start Date</label>
            <Input
              type="date"
              value={currentFilters.startDate || ''}
              onChange={handleStartDateChange}
              className="mt-1"
            />
          </div>

          <div>
            <label className="text-sm font-medium">End Date</label>
            <Input
              type="date"
              value={currentFilters.endDate || ''}
              onChange={handleEndDateChange}
              className="mt-1"
            />
          </div>

          <div>
            <label className="text-sm font-medium">Provider</label>
            <Select
              value={currentFilters.provider || 'all'}
              onValueChange={handleProviderChange}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Providers</SelectItem>
                <SelectItem value="openai">OpenAI</SelectItem>
                <SelectItem value="groq">Groq</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
                <SelectItem value="anthropic">Anthropic</SelectItem>
                <SelectItem value="testleaf">TestLeaf</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Action Type</label>
            <Select
              value={currentFilters.actionType || 'all'}
              onValueChange={handleActionTypeChange}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="parsing">Requirement Parsing</SelectItem>
                <SelectItem value="requirement_scoring">Requirement Evaluation</SelectItem>
                <SelectItem value="generation">Test Case Generation</SelectItem>
                <SelectItem value="test_case_evaluation">Test Case Evaluation</SelectItem>
                <SelectItem value="chatbot_query">Smart Helper</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Status</label>
            <Select
              value={currentFilters.status || 'all'}
              onValueChange={handleStatusChange}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="timeout">Timeout</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end">
            <Button variant="outline" size="sm" onClick={handleReset} className="w-full">
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset Filters
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
