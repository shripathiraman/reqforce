export type HitlStatus = 'pending' | 'resolved' | 'expired';
export type HitlDecision = 'approved' | 'rejected' | 'requested_changes';

/** The requirement as it was scored. Reviews of the old backend have other fields, or text. */
export interface RequirementSnapshot {
  ticketKey?: string;
  title?: string;
  description?: string;
  acceptanceCriteria?: string[] | string;
  reason?: string;
  improvements?: string[];
}

export interface HitlReview {
  id: string;
  tenantId: string;
  jiraTicketId: string;
  initialScore: number | null;
  requirementSnapshot: RequirementSnapshot | null;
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

/** A decision goes to a review in the queue, or to whatever review the ticket has. */
export type ReviewTarget = { reviewId: string } | { ticketId: string };

export interface SubmitHitlDecisionDto {
  decision: HitlDecision;
  reason?: string;
}
