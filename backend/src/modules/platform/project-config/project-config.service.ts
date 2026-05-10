import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ProjectScoringConfig } from './entities/project-scoring-config.entity';
import { ScoringConfigVersion } from './entities/scoring-config-version.entity';
import { ConfigVersioningService } from './config-versioning.service';
import { ConfigValidationService } from './config-validation.service';
import { UpsertProjectConfigDto } from './dto/upsert-project-config.dto';

@Injectable()
export class ProjectConfigService {
  private readonly logger = new Logger(ProjectConfigService.name);

  constructor(
    @InjectRepository(ProjectScoringConfig)
    private readonly configRepository: Repository<ProjectScoringConfig>,
    private readonly versioningService: ConfigVersioningService,
    private readonly validationService: ConfigValidationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findByProject(projectId: string): Promise<ProjectScoringConfig> {
    const config = await this.configRepository.findOne({
      where: { projectId, isActive: true },
    });
    if (!config) {
      throw new NotFoundException(`No scoring config found for project ${projectId}`);
    }
    return config;
  }

  async create(
    projectId: string,
    dto: UpsertProjectConfigDto,
    userId: string,
  ): Promise<ProjectScoringConfig> {
    this.validationService.validate(dto);

    const existing = await this.configRepository.findOne({
      where: { projectId, isActive: true },
    });
    if (existing) {
      throw new ConflictException(
        `A scoring config already exists for project ${projectId}. Use PUT to update it.`,
      );
    }

    const config = this.configRepository.create({
      projectId,
      templateId: dto.templateId,
      ruleOverrides: (dto.ruleOverrides as any) ?? null,
      promptOverrideTags: dto.promptOverrideTags ?? null,
      customPrompt: dto.customPrompt ?? null,
      thresholdBlocker: dto.thresholdBlocker ?? 3,
      thresholdRefinement: dto.thresholdRefinement ?? 7,
      ruleEngineWeight: dto.ruleEngineWeight ?? 0.5,
      llmAdjustmentWeight: dto.llmAdjustmentWeight ?? 0.5,
      ...(dto.strategyMapping ? { strategyMapping: dto.strategyMapping as any } : {}),
      llmModel: dto.llmModel ?? 'claude-opus-4-6',
      llmMaxTokens: dto.llmMaxTokens ?? 1500,
      llmConfidenceThreshold: dto.llmConfidenceThreshold ?? 70,
      isActive: true,
      createdBy: userId,
    } as any) as unknown as ProjectScoringConfig;

    const saved = await this.configRepository.save(config) as ProjectScoringConfig;

    await this.versioningService.saveVersion(
      saved.id,
      this.toSnapshot(saved),
      userId,
      dto.changeSummary ?? 'Initial configuration',
    );

    this.eventEmitter.emit('scoring.config.updated', projectId);
    this.logger.log(`Scoring config created for project ${projectId}: ${saved.id}`);
    return saved;
  }

  async update(
    projectId: string,
    dto: UpsertProjectConfigDto,
    userId: string,
  ): Promise<ProjectScoringConfig> {
    this.validationService.validate(dto);

    const config = await this.findByProject(projectId);

    if (dto.templateId) config.templateId = dto.templateId;
    if (dto.ruleOverrides !== undefined) config.ruleOverrides = dto.ruleOverrides as any;
    if (dto.promptOverrideTags !== undefined) config.promptOverrideTags = dto.promptOverrideTags;
    if (dto.customPrompt !== undefined) config.customPrompt = dto.customPrompt;
    if (dto.thresholdBlocker !== undefined) config.thresholdBlocker = dto.thresholdBlocker;
    if (dto.thresholdRefinement !== undefined) config.thresholdRefinement = dto.thresholdRefinement;
    if (dto.ruleEngineWeight !== undefined) config.ruleEngineWeight = dto.ruleEngineWeight;
    if (dto.llmAdjustmentWeight !== undefined) config.llmAdjustmentWeight = dto.llmAdjustmentWeight;
    if (dto.strategyMapping !== undefined) config.strategyMapping = dto.strategyMapping as any;
    if (dto.llmModel !== undefined) config.llmModel = dto.llmModel;
    if (dto.llmMaxTokens !== undefined) config.llmMaxTokens = dto.llmMaxTokens;
    if (dto.llmConfidenceThreshold !== undefined) config.llmConfidenceThreshold = dto.llmConfidenceThreshold;

    const saved = await this.configRepository.save(config);

    await this.versioningService.saveVersion(
      saved.id,
      this.toSnapshot(saved),
      userId,
      dto.changeSummary ?? 'Configuration updated',
    );

    this.eventEmitter.emit('scoring.config.updated', projectId);
    this.logger.log(`Scoring config updated for project ${projectId}`);
    return saved;
  }

  async getHistory(projectId: string): Promise<ScoringConfigVersion[]> {
    const config = await this.findByProject(projectId);
    return this.versioningService.getHistory(config.id);
  }

  async getVersion(projectId: string, versionId: string): Promise<ScoringConfigVersion> {
    // Ensure the config belongs to this project before exposing
    const config = await this.findByProject(projectId);
    const version = await this.versioningService.getVersion(versionId);
    if (version.configId !== config.id) {
      throw new NotFoundException(`Version ${versionId} not found for project ${projectId}`);
    }
    return version;
  }

  async rollback(
    projectId: string,
    versionId: string,
    userId: string,
  ): Promise<ProjectScoringConfig> {
    const config = await this.findByProject(projectId);
    const restored = await this.versioningService.rollback(versionId, config.id, userId);
    this.eventEmitter.emit('scoring.config.updated', projectId);
    return restored;
  }

  private toSnapshot(config: ProjectScoringConfig): Record<string, any> {
    return {
      id: config.id,
      projectId: config.projectId,
      templateId: config.templateId,
      ruleOverrides: config.ruleOverrides,
      promptOverrideTags: config.promptOverrideTags,
      customPrompt: config.customPrompt,
      thresholdBlocker: config.thresholdBlocker,
      thresholdRefinement: config.thresholdRefinement,
      ruleEngineWeight: config.ruleEngineWeight,
      llmAdjustmentWeight: config.llmAdjustmentWeight,
      strategyMapping: config.strategyMapping,
      llmModel: config.llmModel,
      llmMaxTokens: config.llmMaxTokens,
      llmConfidenceThreshold: config.llmConfidenceThreshold,
      isActive: config.isActive,
      createdBy: config.createdBy,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  }
}
