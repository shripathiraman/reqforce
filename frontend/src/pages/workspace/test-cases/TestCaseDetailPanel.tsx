/**
 * Test Case Detail Panel — Display test case details with actions
 */

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, Edit } from 'lucide-react';
import { TypeBadge } from '@/components/shared/TypeBadge';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { TestStepList } from './TestStepList';
import { ApprovalButtons } from './ApprovalButtons';
import { Badge } from '@/components/ui/badge';
import { IconButton } from '@/components/shared/IconButton';
import type { TestCase } from '@/types/test-case.types';

interface TestCaseDetailPanelProps {
  testCase: TestCase;
  onClose: () => void;
  onEdit: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onRegenerate: (id: string) => void;
  isMutating: boolean;
}

export function TestCaseDetailPanel({
  testCase,
  onClose,
  onEdit,
  onApprove,
  onReject,
  onRegenerate,
  isMutating,
}: TestCaseDetailPanelProps) {
  return (
    <Card className="mt-4">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg">{testCase.title}</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onEdit} disabled={isMutating}>
            <Edit className="mr-1.5 h-4 w-4" /> Edit
          </Button>
          <IconButton label="Close" onClick={onClose}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={testCase.type} />
          <PriorityBadge priority={testCase.priority} />
          <StatusBadge status={testCase.status} />
        </div>

        <div className="grid gap-2 text-sm md:grid-cols-3">
          <div>
            <span className="text-muted-foreground">Module:</span> {testCase.module}
          </div>
          <div>
            <span className="text-muted-foreground">Ticket:</span> {testCase.traceabilityLink}
          </div>
          <div>
            <span className="text-muted-foreground">Cost:</span> €{Number(testCase.generationCost)?.toFixed(4)}
          </div>
        </div>

        {(testCase.tags ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Tags: </span>
            {(testCase.tags ?? []).map((tag) => (
              <Badge key={tag} variant="secondary" className="text-[10px] py-0">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        <TestStepList steps={testCase.steps ?? []} />

        <ApprovalButtons
          testCaseId={testCase.id}
          status={testCase.status}
          isMutating={isMutating}
          onApprove={onApprove}
          onReject={onReject}
          onRegenerate={onRegenerate}
        />
      </CardContent>
    </Card>
  );
}
