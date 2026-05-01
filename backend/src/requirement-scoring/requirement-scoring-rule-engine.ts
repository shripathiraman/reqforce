export interface RuleEngineInput {
  title: string;
  businessValue: string;
  acceptanceCriteria: string[];
  constraints: string[];
}

export interface RuleEngineBreakdown {
  title: { score: number; max: number; notes: string };
  businessValue: { score: number; max: number; notes: string };
  acceptanceCriteria: { score: number; max: number; notes: string };
  clarityConstraints: { score: number; max: number; notes: string };
}

export interface RuleEngineResult {
  score: number;
  breakdown: RuleEngineBreakdown;
  improvements: string[];
}

const USER_STORY_PATTERN = /as\s+a\s+.+,?\s+i\s+want\s+.+,?\s+so\s+that\s+.+/i;
const QUANTIFIABLE_PATTERN = /\d+\s*(%|x|times|seconds?|ms|minutes?|hours?|days?|records?|users?|transactions?)|reduce|increase|save|improve|faster|unblock/i;
const CONSTRAINT_KEYWORDS = /performance|security|scalability|compliance|sla|timeout|max|min|limit|must|only|restricted|exclud|scope|deadline|<\s*\d|\d+\s*ms|\d+\s*s\b/i;

function scoreTitle(title: string): { score: number; notes: string } {
  if (!title || title.trim().length === 0) {
    return { score: 0, notes: 'Title is missing' };
  }
  if (USER_STORY_PATTERN.test(title)) {
    return { score: 1, notes: 'Follows "As a…I want…so that" format' };
  }
  return { score: 0, notes: 'Does not follow user story format; missing role, action, or value clause' };
}

function scoreBusinessValue(businessValue: string): { score: number; notes: string } {
  if (!businessValue || businessValue.trim().length === 0) {
    return { score: 0, notes: 'Business value is missing' };
  }
  if (QUANTIFIABLE_PATTERN.test(businessValue)) {
    return { score: 2, notes: 'Business value is explicit and quantified' };
  }
  return { score: 1, notes: 'Business value is stated but lacks quantifiable metrics' };
}

function scoreAcceptanceCriteria(criteria: string[]): { score: number; notes: string } {
  const count = criteria.filter(ac => ac && ac.trim().length > 0).length;
  if (count === 0) {
    return { score: 0, notes: 'No acceptance criteria provided' };
  }
  if (count >= 5) {
    return { score: 3, notes: `${count} ACs — comprehensive coverage` };
  }
  if (count >= 3) {
    return { score: 2, notes: `${count} ACs — moderate coverage, consider edge/negative cases` };
  }
  return { score: 1, notes: `${count} AC(s) — minimal; needs more scenarios` };
}

function scoreClarityConstraints(constraints: string[]): { score: number; notes: string } {
  const valid = constraints.filter(c => c && c.trim().length > 0);
  if (valid.length === 0) {
    return { score: 0, notes: 'No constraints provided' };
  }
  const technical = valid.filter(c => CONSTRAINT_KEYWORDS.test(c));
  if (technical.length >= 3) {
    return { score: 3, notes: `${valid.length} constraints with clear technical details` };
  }
  if (technical.length >= 1 || valid.length >= 2) {
    return { score: 2, notes: `${valid.length} constraint(s) — some technical detail present` };
  }
  return { score: 1, notes: 'Constraints exist but lack technical specificity' };
}

export function runRuleEngine(input: RuleEngineInput): RuleEngineResult {
  const titleResult = scoreTitle(input.title);
  const bvResult = scoreBusinessValue(input.businessValue);
  const acResult = scoreAcceptanceCriteria(input.acceptanceCriteria);
  const ccResult = scoreClarityConstraints(input.constraints);

  const score = titleResult.score + bvResult.score + acResult.score + ccResult.score;

  const breakdown: RuleEngineBreakdown = {
    title: { score: titleResult.score, max: 1, notes: titleResult.notes },
    businessValue: { score: bvResult.score, max: 2, notes: bvResult.notes },
    acceptanceCriteria: { score: acResult.score, max: 3, notes: acResult.notes },
    clarityConstraints: { score: ccResult.score, max: 3, notes: ccResult.notes },
  };

  const improvements: string[] = [];
  if (titleResult.score < 1) improvements.push('Rewrite title using "As a [role], I want [action], so that [value]" format');
  if (bvResult.score < 2) improvements.push('Quantify business value with measurable metrics (%, time saved, transaction count)');
  if (acResult.score < 3) improvements.push('Add more acceptance criteria covering edge cases and negative scenarios');
  if (ccResult.score < 3) improvements.push('Define technical constraints: performance targets, security scope, data limits');

  return { score, breakdown, improvements };
}
