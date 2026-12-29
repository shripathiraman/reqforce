import { CircleCheck, CircleDashed, CircleX } from 'lucide-react';
import type { TicketCoverage } from '@/types/coverage.types';
import { GapDetailPanel } from './GapDetailPanel';

const STATUS = {
  covered: { label: 'Covered', icon: CircleCheck, color: 'text-emerald-700 dark:text-emerald-400' },
  partial: { label: 'Partial', icon: CircleDashed, color: 'text-amber-700 dark:text-amber-400' },
  missing: { label: 'No tests', icon: CircleX, color: 'text-red-700 dark:text-red-400' },
};

const COLUMNS = ['Requirement', 'Module', 'Priority', 'Test cases', 'Score', 'Status', 'Gaps'];

interface CoverageTableProps {
  tickets: TicketCoverage[];
}

export function CoverageTable({ tickets }: CoverageTableProps) {
  return (
    // Focusable, so the keyboard can scroll it on a narrow screen
    <div
      role="region"
      aria-label="Requirements table"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="overflow-x-auto rounded-xl border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full min-w-[48rem] text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {tickets.map((ticket) => {
            const status = STATUS[ticket.status];
            return (
              <tr key={ticket.ticketId}>
                <th scope="row" className="px-4 py-3 font-normal">
                  <span className="block text-xs text-muted-foreground">{ticket.ticketId}</span>{' '}
                  <span className="font-medium">{ticket.title}</span>
                </th>
                <td className="px-4 py-3">{ticket.module || 'Unassigned'}</td>
                <td className="px-4 py-3">{ticket.priority || 'None'}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                  {ticket.testCount} of {ticket.expectedCount}
                </td>
                <td className="px-4 py-3 tabular-nums">{Math.round(ticket.score)}%</td>
                <td className="px-4 py-3">
                  <span className={`flex items-center gap-1.5 whitespace-nowrap ${status.color}`}>
                    <status.icon className="h-4 w-4" aria-hidden="true" />
                    {status.label}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {ticket.gaps ? (
                    <GapDetailPanel ticket={ticket} gaps={ticket.gaps} />
                  ) : (
                    <span className="text-muted-foreground">Not analysed</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
