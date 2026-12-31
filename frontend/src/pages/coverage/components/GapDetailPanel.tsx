import { DrawerHeader } from '@/components/shared/DrawerHeader';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from '@/components/ui/sheet';
import type { GapAnalysis, TicketCoverage } from '@/types/coverage.types';

const RISK_LABELS = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };

interface GapDetailPanelProps {
  ticket: TicketCoverage;
  gaps: GapAnalysis;
}

export function GapDetailPanel({ ticket, gaps }: GapDetailPanelProps) {
  const sections = [
    { title: 'Acceptance criteria without a test', items: gaps.missingCriteria ?? [] },
    { title: 'Edge cases without a test', items: gaps.missingEdgeCases ?? [] },
    { title: 'Non-functional requirements without a test', items: gaps.missingNFR ?? [] },
  ].filter((section) => section.items.length > 0);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`View gaps for ${ticket.ticketId}`}>
          View gaps
        </Button>
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md" hideCloseButton>
        <DrawerHeader title={ticket.title} description={`Saved gap analysis for ${ticket.ticketId}`} />
        <div className="flex-1 overflow-y-auto p-6">
        {gaps.riskLevel && <p className="font-medium">{RISK_LABELS[gaps.riskLevel]}</p>}
        {sections.map((section) => (
          <section key={section.title} className="mt-6">
            <h3 className="text-sm font-semibold">{section.title}</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        {sections.length === 0 && <p className="mt-6 text-sm">This analysis lists no gaps.</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
