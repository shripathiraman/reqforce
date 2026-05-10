import { Injectable } from '@nestjs/common';
import { Template, ScoringRule } from './entities/template.entity';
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
}

@Injectable()
export class TemplateInheritanceService {
  /**
   * Merge a template with a project's overrides to produce the final scoring config
   * used at runtime. Called once per project on cache load / config update.
   */
  computeEffectiveConfig(template: Template, config: ProjectScoringConfig): EffectiveConfig {
    // Rules: project overrides replace the template's rule set entirely when set.
    // The UI always sends the full modified array, never a partial patch.
    const rules: ScoringRule[] = config.ruleOverrides ?? template.rules;

    // LLM prompt: custom prompt wins, otherwise base + selected tag additions
    let llmSystemPrompt: string;
    if (config.customPrompt) {
      llmSystemPrompt = config.customPrompt;
    } else {
      const selectedTagIds: string[] = config.promptOverrideTags ?? [];
      const additions = template.llmInstructionTags
        .filter(tag => selectedTagIds.includes(tag.id))
        .map(tag => tag.promptAddition)
        .join('\n\n');
      llmSystemPrompt = additions
        ? `${template.llmPromptBase}\n\n${additions}`
        : template.llmPromptBase;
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
    };
  }

  /**
   * Determine the improvement strategy from a score using the project's strategy mapping.
   * Falls back to the built-in thresholds if no range matches.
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
    // built-in fallback
    if (score <= 3) return 'MAJOR_REVISION';
    if (score <= 6) return 'QUICK_FIX';
    return 'READY';
  }
}
