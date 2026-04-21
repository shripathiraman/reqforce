import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { User } from '../users/entities/user.entity';
import {
  ChangePasswordDto,
  ProfileResponseDto,
  UpdateMyJiraTokenDto,
  UpdateMyLlmKeysDto,
} from './dto';
import { AuditService } from '../audit/audit.service';
import { AuditActionType, AuditEntityType } from '../audit/entities/audit-log.entity';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);
  private readonly BCRYPT_SALT_ROUNDS = 12;
  private columnsEnsured = false;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    private readonly settingsService: SettingsService,
  ) {}

  async getMyProfile(userId: string): Promise<ProfileResponseDto> {
    await this.ensureExtendedColumns();

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException('User profile not found');
    }

    const llmSettings = await this.settingsService.getLlmSettings();

    return ProfileResponseDto.fromEntity(user, {
      orgPrimaryProvider: llmSettings.primary?.provider || '',
      orgFallbackProvider: llmSettings.fallback?.provider || '',
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ message: string }> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    const isValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const isSame = await bcrypt.compare(dto.newPassword, user.passwordHash);
    if (isSame) {
      throw new BadRequestException('New password must be different from current password');
    }

    const hashedNewPassword = await bcrypt.hash(dto.newPassword, this.BCRYPT_SALT_ROUNDS);
    await this.userRepository.update(userId, {
      passwordHash: hashedNewPassword,
      mustChangePassword: false,
    });

    await this.auditService.log({
      actionType: AuditActionType.PASSWORD_CHANGED,
      entityType: AuditEntityType.USER,
      entityId: userId,
      userId,
      userRole: user.role,
      afterSnapshot: { message: 'Password changed' },
    });

    this.logger.log(`Password changed for user: ${userId}`);
    return { message: 'Password updated successfully' };
  }

  async updateMyJiraToken(
    userId: string,
    dto: UpdateMyJiraTokenDto,
  ): Promise<{ message: string }> {
    await this.ensureExtendedColumns();

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (dto.jiraApiToken === undefined) {
      return { message: 'No Jira token change requested' };
    }

    const token = dto.jiraApiToken.trim();

    if (!token) {
      user.jiraApiTokenEncrypted = null;
    } else {
      const encryptedData = this.encryptSecret(
        JSON.stringify({ email: user.email, token }),
      );
      user.jiraApiTokenEncrypted = encryptedData;
    }

    await this.userRepository.save(user);

    await this.auditService.log({
      actionType: AuditActionType.USER_UPDATE,
      entityType: AuditEntityType.USER,
      entityId: userId,
      userId,
      userRole: user.role,
      afterSnapshot: {
        jiraTokenState: token ? 'set' : 'cleared',
      },
    });

    this.logger.log(`Jira token updated for user: ${userId}`);
    return { message: 'Jira token settings updated successfully' };
  }

  async updateMyLlmKeys(
    userId: string,
    dto: UpdateMyLlmKeysDto,
  ): Promise<{ message: string }> {
    await this.ensureExtendedColumns();

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('User not found');
    }

    let touched = false;

    if (dto.primaryLlmApiKey !== undefined) {
      const primaryKey = dto.primaryLlmApiKey.trim();
      user.primaryLlmApiKeyEncrypted = primaryKey
        ? this.encryptSecret(primaryKey)
        : null;
      touched = true;
    }

    if (dto.fallbackLlmApiKey !== undefined) {
      const fallbackKey = dto.fallbackLlmApiKey.trim();
      user.fallbackLlmApiKeyEncrypted = fallbackKey
        ? this.encryptSecret(fallbackKey)
        : null;
      touched = true;
    }

    if (!touched) {
      return { message: 'No LLM key change requested' };
    }

    await this.userRepository.save(user);

    await this.auditService.log({
      actionType: AuditActionType.USER_UPDATE,
      entityType: AuditEntityType.USER,
      entityId: userId,
      userId,
      userRole: user.role,
      afterSnapshot: {
        hasPersonalPrimaryKey: Boolean(user.primaryLlmApiKeyEncrypted),
        hasPersonalFallbackKey: Boolean(user.fallbackLlmApiKeyEncrypted),
      },
    });

    this.logger.log(`Personal LLM keys updated for user: ${userId}`);
    return { message: 'Personal LLM key settings updated successfully' };
  }

  private async ensureExtendedColumns(): Promise<void> {
    if (this.columnsEnsured) {
      return;
    }

    await this.userRepository.query(
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_llm_api_key VARCHAR(1000) DEFAULT NULL',
    );
    await this.userRepository.query(
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS fallback_llm_api_key VARCHAR(1000) DEFAULT NULL',
    );

    this.columnsEnsured = true;
  }

  private encryptSecret(plainText: string): string {
    const key = Buffer.from(
      this.configService.get<string>('AES_ENCRYPTION_KEY', '0'.repeat(64)),
      'hex',
    );
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    let encrypted = cipher.update(plainText, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
  }
}
