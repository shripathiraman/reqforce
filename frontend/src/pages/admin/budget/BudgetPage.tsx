import { useId, useState } from 'react';
import { useFeatureFlag } from '@/providers/FeatureFlagsProvider';
import { PageContainer } from '@/components/shared/PageContainer';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, AlertTriangle, AlertCircle, BarChart3, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useBudgetSettings, useBudgetUsage, useSaveBudget } from '@/hooks/useBudget';
import { getErrorMessage } from '@/utils/http';
import { cn } from '@/utils/cn';
import type { BudgetSettings, BudgetUsage, ExhaustionBehavior } from '@/types/budget';

type BudgetFormState = {
  monthlyLimit: string;
  alertThreshold: string;
  generationAllocation: string;
  chatbotAllocation: string;
  parsingAllocation: string;
  exhaustionBehavior: ExhaustionBehavior;
};

function getInitialBudgetValues(config?: BudgetSettings): BudgetFormState {
  return {
    monthlyLimit: String(config?.monthlyLimit ?? 0),
    alertThreshold: String(config?.alertThreshold ?? 80),
    generationAllocation: String(config?.allocations?.generation ?? 40),
    chatbotAllocation: String(config?.allocations?.chatbot ?? 40),
    parsingAllocation: String(config?.allocations?.parsing ?? 20),
    exhaustionBehavior: config?.exhaustionBehavior ?? 'fallback_to_groq',
  };
}

/**
 * Current Month Usage Card - Shows spending against limit
 */
function CurrentUsageCard({ usage, alertThreshold }: { usage?: BudgetUsage; alertThreshold: number }) {
  if (!usage) return null;

  const percentUsed = usage.percentage || 0;
  const isWarning = percentUsed >= alertThreshold && percentUsed < 100;
  const isError = percentUsed >= 100;
  
  const getProgressColor = () => {
    if (percentUsed >= 100) return 'bg-destructive';
    if (percentUsed >= 85) return 'bg-yellow-500';
    if (percentUsed >= 60) return 'bg-orange-500';
    return 'bg-green-500';
  };

  const formatCost = (cost: number) => `€${cost.toFixed(2)}`;

  return (
    <div className="space-y-4 mb-6">
      {/* Usage Banner */}
      <Card className="border-0 bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900/50 dark:to-slate-800/50">
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Current Month: {usage.period}</p>
                <p className="text-2xl font-bold mt-1">
                  {formatCost(usage.totalCost)} <span className="text-lg font-normal text-muted-foreground">of {formatCost(usage.limit)}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold">{percentUsed.toFixed(1)}%</p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', getProgressColor())}
                  style={{ width: `${Math.min(percentUsed, 100)}%` }}
                />
              </div>
            </div>

            {/* Breakdown by Action Type */}
            {usage.breakdown && (
              <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t">
                {[
                  { key: 'generation', label: 'Generation', color: 'bg-blue-100 dark:bg-blue-900/30' },
                  { key: 'chatbot_query', label: 'Chatbot', color: 'bg-green-100 dark:bg-green-900/30' },
                  { key: 'parsing', label: 'Parsing', color: 'bg-yellow-100 dark:bg-yellow-900/30' },
                  { key: 'intent', label: 'Intent', color: 'bg-purple-100 dark:bg-purple-900/30' },
                ].map(({ key, label, color }) => (
                  <div key={key} className={cn('rounded-md p-2', color)}>
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <p className="text-sm font-semibold">
                      {formatCost(usage.breakdown?.[key]?.cost || 0)}
                      <span className="text-xs font-normal ml-1">({(usage.breakdown?.[key]?.percent || 0).toFixed(0)}%)</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Warning Banners */}
      {isError && (
        <Card className="border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20">
          <CardContent className="pt-6">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-red-800 dark:text-red-200">Monthly Budget Exceeded</p>
                <p className="text-sm text-red-700 dark:text-red-300">
                  You have used {percentUsed.toFixed(1)}% of your monthly budget. AI calls now use only Groq, or stop, as chosen below.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      {isWarning && !isError && (
        <Card className="border-yellow-500/50 dark:border-yellow-600/50 bg-yellow-50 dark:bg-yellow-900/20">
          <CardContent className="pt-6">
            <div className="flex gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Budget Alert</p>
                <p className="text-sm text-yellow-700 dark:text-yellow-300">
                  You have used {percentUsed.toFixed(1)}% of your monthly budget (threshold: {alertThreshold}%).
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/**
 * Budget Configuration Form
 */
function BudgetConfigForm({ config }: { config?: BudgetSettings }) {
  const updateBudget = useSaveBudget();
  const { data: usage } = useBudgetUsage();
  const id = useId();
  const budgetAlertsEnabled = useFeatureFlag('budget_alerts');
  const initialValues = getInitialBudgetValues(config);
  const [monthlyLimit, setMonthlyLimit] = useState(initialValues.monthlyLimit);
  const [alertThreshold, setAlertThreshold] = useState(initialValues.alertThreshold);
  const [generationAllocation, setGenerationAllocation] = useState(initialValues.generationAllocation);
  const [chatbotAllocation, setChatbotAllocation] = useState(initialValues.chatbotAllocation);
  const [parsingAllocation, setParsingAllocation] = useState(initialValues.parsingAllocation);
  const [exhaustionBehavior, setExhaustionBehavior] = useState(initialValues.exhaustionBehavior);

  const allocationTotal = Number(generationAllocation) + Number(chatbotAllocation) + Number(parsingAllocation);
  const isValid = allocationTotal === 100;
  const isSaved = 
    monthlyLimit === initialValues.monthlyLimit &&
    alertThreshold === initialValues.alertThreshold &&
    generationAllocation === initialValues.generationAllocation &&
    chatbotAllocation === initialValues.chatbotAllocation &&
    parsingAllocation === initialValues.parsingAllocation &&
    exhaustionBehavior === initialValues.exhaustionBehavior;

  const handleReset = () => {
    setMonthlyLimit(initialValues.monthlyLimit);
    setAlertThreshold(initialValues.alertThreshold);
    setGenerationAllocation(initialValues.generationAllocation);
    setChatbotAllocation(initialValues.chatbotAllocation);
    setParsingAllocation(initialValues.parsingAllocation);
    setExhaustionBehavior(initialValues.exhaustionBehavior);
  };

  const handleSave = () => {
    updateBudget.mutate({
      monthlyLimit: Number(monthlyLimit),
      alertThreshold: Number(alertThreshold),
      allocations: {
        generation: Number(generationAllocation),
        chatbot: Number(chatbotAllocation),
        parsing: Number(parsingAllocation),
      },
      exhaustionBehavior,
    }, {
      onSuccess: () => {
        toast.success('Budget configuration saved');
      },
      onError: (error: unknown) => {
        toast.error(getErrorMessage(error, 'Failed to save budget configuration'));
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Current Usage Section */}
      {budgetAlertsEnabled && <CurrentUsageCard usage={usage} alertThreshold={Number(initialValues.alertThreshold)} />}

      {/* Configuration Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <CardTitle>Budget Configuration</CardTitle>
            <CardDescription>Set spending limits and allocation percentages.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReset}
              disabled={updateBudget.isPending}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={updateBudget.isPending || !isValid || isSaved}
            >
              {updateBudget.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Budget
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Monthly Limit & Alert Threshold - Top Row */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-limit`} className="text-sm font-medium">Monthly Limit</label>
              <div className="flex items-center mt-1">
                <span className="absolute ml-3 text-sm font-medium text-muted-foreground">€</span>
                <Input
                  id={`${id}-limit`} 
                  type="number" 
                  value={monthlyLimit} 
                  onChange={(e) => setMonthlyLimit(e.target.value)} 
                  className="pl-7"
                  step="0.01"
                  min="0"
                />
              </div>
            </div>
            {budgetAlertsEnabled && (
              <div>
                <label htmlFor={`${id}-threshold`} className="text-sm font-medium">Alert Threshold</label>
                <div className="relative flex items-center mt-1">
                  <Input
                  id={`${id}-threshold`}
                    type="number"
                    value={alertThreshold}
                    onChange={(e) => setAlertThreshold(e.target.value)}
                    className="pr-12"
                    step="1"
                    min="0"
                    max="100"
                  />
                  <span className="absolute right-8 text-sm font-medium text-muted-foreground">%</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <p id={`${id}-exhausted`} className="text-sm font-medium">When the budget is used up</p>
            <Select
              value={exhaustionBehavior}
              onValueChange={(value) => setExhaustionBehavior(value as ExhaustionBehavior)}
            >
              <SelectTrigger
                aria-labelledby={`${id}-exhausted`}
                aria-describedby={`${id}-exhausted-help`}
                className="mt-1 sm:w-64"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fallback_to_groq">Use only Groq</SelectItem>
                <SelectItem value="hard_stop">Stop all AI calls</SelectItem>
              </SelectContent>
            </Select>
            <p id={`${id}-exhausted-help`} className="text-xs text-muted-foreground mt-1">
              Groq also costs money, so the cost can go above the limit unless you stop all calls.
            </p>
          </div>

          {/* Allocation Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Budget Allocation
              </p>
              <span className={cn(
                'text-sm font-medium',
                isValid ? 'text-green-600 dark:text-green-400' : 'text-destructive'
              )}>
                {allocationTotal}%
              </span>
            </div>

            {/* Allocation Inputs */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${id}-generation`} className="text-sm font-medium">Generation</label>
                <Input
                  id={`${id}-generation`} 
                  type="number" 
                  value={generationAllocation} 
                  onChange={(e) => setGenerationAllocation(e.target.value)} 
                  className="mt-1"
                  step="1"
                  min="0"
                  max="100"
                />
              </div>
              <div>
                <label htmlFor={`${id}-chatbot`} className="text-sm font-medium">Chatbot</label>
                <Input
                  id={`${id}-chatbot`} 
                  type="number" 
                  value={chatbotAllocation} 
                  onChange={(e) => setChatbotAllocation(e.target.value)} 
                  className="mt-1"
                  step="1"
                  min="0"
                  max="100"
                />
              </div>
              <div>
                <label htmlFor={`${id}-parsing`} className="text-sm font-medium">Parsing</label>
                <Input
                  id={`${id}-parsing`} 
                  type="number" 
                  value={parsingAllocation} 
                  onChange={(e) => setParsingAllocation(e.target.value)} 
                  className="mt-1"
                  step="1"
                  min="0"
                  max="100"
                />
              </div>
            </div>

            {/* Visual Allocation Bar */}
            <div className="space-y-2">
              <div className="flex h-8 w-full rounded-md overflow-hidden bg-muted">
                <div
                  className="bg-blue-500 transition-all"
                  style={{ width: `${Number(generationAllocation)}%` }}
                  title={`Generation: ${generationAllocation}%`}
                />
                <div
                  className="bg-green-500 transition-all"
                  style={{ width: `${Number(chatbotAllocation)}%` }}
                  title={`Chatbot: ${chatbotAllocation}%`}
                />
                <div
                  className="bg-yellow-500 transition-all"
                  style={{ width: `${Number(parsingAllocation)}%` }}
                  title={`Parsing: ${parsingAllocation}%`}
                />
                {allocationTotal < 100 && (
                  <div
                    className="bg-muted-foreground/20 transition-all"
                    style={{ width: `${100 - allocationTotal}%` }}
                    title={`Unallocated: ${100 - allocationTotal}%`}
                  />
                )}
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Generation {generationAllocation}%</span>
                <span>Chatbot {chatbotAllocation}%</span>
                <span>Parsing {parsingAllocation}%</span>
              </div>
            </div>

            {!isValid && (
              <p className="text-sm text-destructive">
                Allocation total is {allocationTotal}% — must equal 100%.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function BudgetPage() {
  const { data: config } = useBudgetSettings();
  const key = JSON.stringify(config ?? {});

  return (
    <PageContainer 
      title="Budget Configuration" 
      description="Manage your monthly budget limits and AI service allocation."
    >
      <ErrorBoundary>
        <BudgetConfigForm key={key} config={config} />
      </ErrorBoundary>
    </PageContainer>
  );
}
