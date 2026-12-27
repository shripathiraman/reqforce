import { Injectable } from '@nestjs/common';
import { Template, ScoringRule, InstructionTag } from './entities/template.entity';
import { ProjectScoringConfig } from '../../platform/project-config/entities/project-scoring-config.entity';

export interface EffectiveConfig {
  projectId: string;
  templateId: string;
  rules: ScoringRule[];
  llmSystemPrompt: string;
  ruleEngineWeight: number;
  llmAdjustmentWeight: number;
  thresholdBlocker: number;
  thresholdRefinement: number;
  llmModel: string | null;
  llmMaxTokens: number;
  llmConfidenceThreshold: number;
  strategyMapping: Record<string, string>;
  langfusePromptName: string | null;
}

@Injectable()
export class TemplateInheritanceService {
  /**
   * Merge an ordered chain of templates (base → ... → most-specific) with a project's overrides
   * to produce the final scoring config used at runtime.
   *
   * Chain is ordered from root ancestor to the directly-assigned template.
   * Rules from each level override parent rules of the same id, and add new ids.
   * Tags are merged across all levels so project configs can select from the full set.
   * The most-specific template's llmPromptBase is used as the prompt foundation.
   */
  computeEffectiveConfig(templateChain: Template[], config: ProjectScoringConfig): EffectiveConfig {
    const { mergedRules, mergedTags, promptBase } = this.mergeTemplateChain(templateChain);

    // Project rule overrides replace the chain-merged rule set entirely when set.
    const rules: ScoringRule[] = config.ruleOverrides ?? mergedRules;

    // LLM prompt: custom prompt wins; otherwise base + selected tag additions from the merged tag set
    let llmSystemPrompt: string;
    if (config.customPrompt) {
      llmSystemPrompt = config.customPrompt;
    } else {
      const selectedTagIds: string[] = config.promptOverrideTags ?? [];
      const additions = mergedTags
        .filter(tag => selectedTagIds.includes(tag.id))
        .map(tag => tag.promptAddition)
        .join('\n\n');
      llmSystemPrompt = additions ? `${promptBase}\n\n${additions}` : promptBase;
    }

    return {
      projectId: config.projectId,
      templateId: config.templateId,
      rules,
      llmSystemPrompt,
      // Decimal columns come back as strings from TypeORM — coerce to number
      ruleEngineWeight: Number(config.ruleEngineWeight),
      llmAdjustmentWeight: Number(config.llmAdjustmentWeight),
      thresholdBlocker: config.thresholdBlocker,
      thresholdRefinement: config.thresholdRefinement,
      llmModel: config.llmModel,
      llmMaxTokens: config.llmMaxTokens,
      llmConfidenceThreshold: config.llmConfidenceThreshold,
      strategyMapping: config.strategyMapping as Record<string, string>,
      langfusePromptName: templateChain[templateChain.length - 1]?.langfusePromptName ?? null,
    };
  }

  /**
   * Merge an ordered chain of templates (base → most-specific).
   * Rules: later templates win on ID conflict; new IDs are appended.
   * Tags: deduplicated by ID across all levels; later definitions win.
   * Prompt: most-specific (last) template's llmPromptBase is used.
   */
  mergeTemplateChain(chain: Template[]): { mergedRules: ScoringRule[]; mergedTags: InstructionTag[]; promptBase: string } {
    const ruleMap = new Map<string, ScoringRule>();
    const tagMap = new Map<string, InstructionTag>();
    let promptBase = '';

    for (const template of chain) {
      for (const rule of template.rules) {
        ruleMap.set(rule.id, rule);
      }
      for (const tag of template.llmInstructionTags) {
        tagMap.set(tag.id, tag);
      }
      // Most specific template's prompt wins
      promptBase = template.llmPromptBase;
    }

    return {
      mergedRules: Array.from(ruleMap.values()),
      mergedTags: Array.from(tagMap.values()),
      promptBase,
    };
  }

  /**
   * Determine the improvement strategy from a score using the project's strategy mapping.
   * Falls back to built-in thresholds if no range matches.
   */
  resolveStrategy(
    score: number,
    strategyMapping: Record<string, string>,
  ): 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY' {
    for (const [range, strategy] of Object.entries(strategyMapping)) {
      const [lo, hi] = range.split('-').map(Number);
      if (score >= lo && score <= hi) {
        return strategy as 'QUICK_FIX' | 'MAJOR_REVISION' | 'READY';
      }
    }
    if (score <= 3) return 'MAJOR_REVISION';
    if (score <= 6) return 'QUICK_FIX';
    return 'READY';
  }
}
