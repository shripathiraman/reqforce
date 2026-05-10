export type HitlStatus = 'pending' | 'resolved' | 'expired';
export type HitlDecision = 'approved' | 'rejected' | 'requested_changes';

export interface HitlReview {
  id: string;
  tenantId: string;
  workflowStateId: string;
  jiraTicketId: string;
  initialScore: number | null;
  requirementSnapshot: Record<string, unknown> | null;
  assignedTo: string;
  status: HitlStatus;
  decision: HitlDecision | null;
  decisionReason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HitlStats {
  pending: number;
  resolved: number;
  expired: number;
  avgResolutionHours: number;
}

export interface SubmitHitlDecisionDto {
  decision: HitlDecision;
  reason?: string;
}
