import { Exclude } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { User, UserRole, UserStatus } from '../../users/entities/user.entity';

export class ProfileResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty({ enum: UserStatus })
  status!: UserStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({
    description: 'Whether the user has a Jira API token configured.',
    example: true,
  })
  hasJiraApiToken!: boolean;

  @ApiProperty({
    description: 'Whether a personal API key is set for the org primary LLM provider.',
    example: false,
  })
  hasPersonalPrimaryKey!: boolean;

  @ApiProperty({
    description: 'Whether a personal API key is set for the org fallback LLM provider.',
    example: true,
  })
  hasPersonalFallbackKey!: boolean;

  @ApiProperty({
    description: 'Current organisation-wide primary provider.',
    example: 'google',
  })
  orgPrimaryProvider!: string;

  @ApiProperty({
    description: 'Current organisation-wide fallback provider.',
    example: 'groq',
  })
  orgFallbackProvider!: string;

  @Exclude()
  passwordHash!: string;

  @Exclude()
  jiraApiTokenEncrypted!: string | null;

  @Exclude()
  primaryLlmApiKeyEncrypted!: string | null;

  @Exclude()
  fallbackLlmApiKeyEncrypted!: string | null;

  static fromEntity(
    user: User,
    options?: { orgPrimaryProvider?: string; orgFallbackProvider?: string },
  ): ProfileResponseDto {
    const dto = new ProfileResponseDto();
    dto.id = user.id;
    dto.email = user.email;
    dto.name = user.name;
    dto.role = user.role;
    dto.status = user.status;
    dto.createdAt = user.createdAt;
    dto.updatedAt = user.updatedAt;
    dto.hasJiraApiToken = Boolean(user.jiraApiTokenEncrypted);
    dto.hasPersonalPrimaryKey = Boolean(user.primaryLlmApiKeyEncrypted);
    dto.hasPersonalFallbackKey = Boolean(user.fallbackLlmApiKeyEncrypted);
    dto.orgPrimaryProvider = options?.orgPrimaryProvider || '';
    dto.orgFallbackProvider = options?.orgFallbackProvider || '';
    return dto;
  }
}
