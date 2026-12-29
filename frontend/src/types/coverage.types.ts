export type CoverageStatus = 'covered' | 'partial' | 'missing';

export interface ModuleCoverage {
  name: string;
  totalTickets: number;
  coveredCount: number;
  partialCount: number;
  missingCount: number;
  score: number;
}

/** Saved by the legacy backend. Older rows may lack a list. */
export interface GapAnalysis {
  missingCriteria?: string[];
  missingEdgeCases?: string[];
  missingNFR?: string[];
  riskLevel?: 'high' | 'medium' | 'low';
}

export interface TicketCoverage {
  ticketId: string;
  title: string;
  module: string | null;
  priority: string | null;
  testCount: number;
  expectedCount: number;
  score: number;
  status: CoverageStatus;
  gaps: GapAnalysis | null;
}

export interface Coverage {
  modules: ModuleCoverage[];
  tickets: TicketCoverage[];
}
