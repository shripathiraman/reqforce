import { Injectable, BadRequestException } from '@nestjs/common';
import { UpsertProjectConfigDto } from './dto/upsert-project-config.dto';

@Injectable()
export class ConfigValidationService {
  validate(dto: UpsertProjectConfigDto): void {
    this.validateWeights(dto);
    this.validateThresholds(dto);
    this.validateRules(dto);
  }

  private validateWeights(dto: UpsertProjectConfigDto): void {
    const rw = dto.ruleEngineWeight;
    const lw = dto.llmAdjustmentWeight;

    // Only validate if both are supplied together
    if (rw !== undefined && lw !== undefined) {
      const sum = Math.round((rw + lw) * 100) / 100; // round to 2dp
      if (sum !== 1.0) {
        throw new BadRequestException(
          `ruleEngineWeight (${rw}) + llmAdjustmentWeight (${lw}) must equal 1.0, got ${sum}`,
        );
      }
    }

    if (rw !== undefined && lw === undefined) {
      throw new BadRequestException(
        'Provide both ruleEngineWeight and llmAdjustmentWeight together',
      );
    }

    if (lw !== undefined && rw === undefined) {
      throw new BadRequestException(
        'Provide both ruleEngineWeight and llmAdjustmentWeight together',
      );
    }
  }

  private validateThresholds(dto: UpsertProjectConfigDto): void {
    const blocker = dto.thresholdBlocker;
    const refinement = dto.thresholdRefinement;

    if (blocker !== undefined && refinement !== undefined && blocker >= refinement) {
      throw new BadRequestException(
        `thresholdBlocker (${blocker}) must be less than thresholdRefinement (${refinement})`,
      );
    }
  }

  private validateRules(dto: UpsertProjectConfigDto): void {
    if (!dto.ruleOverrides) return;

    const ids = dto.ruleOverrides.map(r => r.id);
    const uniqueIds = new Set(ids);
    if (ids.length !== uniqueIds.size) {
      throw new BadRequestException('Rule IDs must be unique within a template');
    }

    for (const rule of dto.ruleOverrides) {
      if (rule.points < 0 || rule.points > 9) {
        throw new BadRequestException(
          `Rule "${rule.name}": points must be between 0 and 9`,
        );
      }
    }
  }
}
