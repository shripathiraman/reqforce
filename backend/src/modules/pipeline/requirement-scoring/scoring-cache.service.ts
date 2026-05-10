import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Template } from '../../workspace/templates/entities/template.entity';
import { ProjectScoringConfig } from '../../platform/project-config/entities/project-scoring-config.entity';
import { TemplateInheritanceService, EffectiveConfig } from '../../workspace/templates/template-inheritance.service';

@Injectable()
export class ScoringCacheService implements OnModuleInit {
  private readonly logger = new Logger(ScoringCacheService.name);
  private readonly cache = new Map<string, EffectiveConfig>();

  constructor(
    @InjectRepository(Template)
    private readonly templateRepository: Repository<Template>,
    @InjectRepository(ProjectScoringConfig)
    private readonly configRepository: Repository<ProjectScoringConfig>,
    private readonly inheritanceService: TemplateInheritanceService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.loadAll();
    this.logger.log(`Scoring cache initialised — ${this.cache.size} project config(s) loaded`);
  }

  /**
   * Returns the effective (merged) config for a project, or null if none is configured.
   * Callers fall back to the built-in hardcoded rule engine when null is returned.
   */
  getProjectConfig(projectId: string): EffectiveConfig | null {
    return this.cache.get(projectId) ?? null;
  }

  @OnEvent('scoring.config.updated')
  async handleConfigUpdated(projectId: string): Promise<void> {
    await this.reloadProject(projectId);
    this.logger.log(`Cache refreshed for project ${projectId}`);
  }

  private async loadAll(): Promise<void> {
    const configs = await this.configRepository.find({ where: { isActive: true } });
    await Promise.all(configs.map(c => this.loadOne(c)));
  }

  private async reloadProject(projectId: string): Promise<void> {
    const config = await this.configRepository.findOne({
      where: { projectId, isActive: true },
    });
    if (!config) {
      this.cache.delete(projectId);
      return;
    }
    await this.loadOne(config);
  }

  private async loadOne(config: ProjectScoringConfig): Promise<void> {
    const template = await this.templateRepository.findOne({
      where: { id: config.templateId },
    });
    if (!template) {
      this.logger.warn(
        `Template ${config.templateId} not found for project ${config.projectId} — skipping cache entry`,
      );
      return;
    }
    const effective = this.inheritanceService.computeEffectiveConfig(template, config);
    this.cache.set(config.projectId, effective);
  }
}
