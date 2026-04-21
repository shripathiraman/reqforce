export interface DimensionScore {
  score: number;
  max: number;
  notes: string;
}

export interface RequirementEvaluation {
  totalScore: number;
  totalPct: number;
  breakdown: {
    title: DimensionScore;
    businessValue: DimensionScore;
    acceptanceCriteria: DimensionScore;
    clarityConstraints: DimensionScore;
  };
  improvements: string[];
  revisedStoryProposal: string;
  autoGenerateTriggered: boolean;
}

export interface ScoreTicketResponseDto {
  ticketId: string;
  requirementScore: number;
  requirementScorePct: number;
  requirementScoreLabel: string;
  requirementScoredAt: Date | string;
  requirementEvaluation: RequirementEvaluation;
}
