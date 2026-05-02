import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ScoringConfigVersion } from './entities/scoring-config-version.entity';
import { ProjectScoringConfig } from './entities/project-scoring-config.entity';

@Injectable()
export class ConfigVersioningService {
  private readonly logger = new Logger(ConfigVersioningService.name);

  constructor(
    @InjectRepository(ScoringConfigVersion)
    private readonly versionRepository: Repository<ScoringConfigVersion>,
    @InjectRepository(ProjectScoringConfig)
    private readonly configRepository: Repository<ProjectScoringConfig>,
  ) {}

  /**
   * Persist a new version snapshot for a config. Marks the previous current as non-current.
   * Called whenever a config is created or updated.
   */
  async saveVersion(
    configId: string,
    snapshot: Record<string, any>,
    changedBy: string,
    changeSummary: string | null,
  ): Promise<ScoringConfigVersion> {
    // Unset the previous current version
    await this.versionRepository.update({ configId, isCurrent: true }, { isCurrent: false });

    const version = this.versionRepository.create({
      configId,
      configSnapshot: snapshot,
      changedBy,
      changeSummary,
      isCurrent: true,
      canRollback: true,
    });

    const saved = await this.versionRepository.save(version);
    this.logger.log(`Version saved for config ${configId}: ${saved.id}`);
    return saved;
  }

  /**
   * Return the version history for a config, newest first.
   */
  async getHistory(configId: string, limit = 20): Promise<ScoringConfigVersion[]> {
    return this.versionRepository.find({
      where: { configId },
      order: { createdAt: 'DESC' },
      take: limit,
      select: ['id', 'configId', 'changedBy', 'changeSummary', 'isCurrent', 'canRollback', 'createdAt'],
    });
  }

  /**
   * Get a specific version by its ID (includes the full snapshot for display).
   */
  async getVersion(versionId: string): Promise<ScoringConfigVersion> {
    const version = await this.versionRepository.findOne({ where: { id: versionId } });
    if (!version) throw new NotFoundException(`Version ${versionId} not found`);
    return version;
  }

  /**
   * Restore a project config to a previous version's snapshot.
   * Saves a new version entry recording the rollback.
   */
  async rollback(
    versionId: string,
    configId: string,
    rolledBackBy: string,
  ): Promise<ProjectScoringConfig> {
    const version = await this.versionRepository.findOne({
      where: { id: versionId, configId, canRollback: true },
    });
    if (!version) {
      throw new NotFoundException(
        `Version ${versionId} not found for config ${configId} or rollback is disabled`,
      );
    }

    const snapshot = version.configSnapshot;

    // Apply snapshot back to the live config (exclude PK and timestamps)
    const { id, created_at, updated_at, createdAt, updatedAt, ...restorable } = snapshot;
    await this.configRepository.update(configId, restorable as Partial<ProjectScoringConfig>);

    const restored = await this.configRepository.findOne({ where: { id: configId } });
    if (!restored) throw new NotFoundException(`Config ${configId} not found after rollback`);

    await this.saveVersion(
      configId,
      { ...snapshot },
      rolledBackBy,
      `Rolled back to version from ${version.createdAt.toISOString().split('T')[0]}`,
    );

    this.logger.log(`Config ${configId} rolled back to version ${versionId} by ${rolledBackBy}`);
    return restored;
  }
}
