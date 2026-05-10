/**
 * Test Step List — Read-only display of test case steps
 */

import type { TestStep } from '@/types/test-case.types';

interface TestStepListProps {
  steps?: TestStep[] | null;
}

export function TestStepList({ steps }: TestStepListProps) {
  const safeSteps = steps ?? [];
  if (safeSteps.length === 0) return null;

  return (
    <div>
      <h4 className="mb-2 font-medium">Test Steps</h4>
      <div className="rounded-md border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-medium">#</th>
              <th className="px-3 py-2 text-left font-medium">Action</th>
              <th className="px-3 py-2 text-left font-medium">Expected Result</th>
            </tr>
          </thead>
          <tbody>
            {safeSteps.map((step) => (
              <tr key={step.stepNumber} className="border-b last:border-0">
                <td className="px-3 py-2 text-muted-foreground">{step.stepNumber}</td>
                <td className="px-3 py-2">{step.action}</td>
                <td className="px-3 py-2">{step.expectedResult}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
