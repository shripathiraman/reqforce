import { IsString, IsOptional, IsArray, IsEnum, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JiraWebhookEvent } from '../entities/jira-webhook.entity';

export class RegisterWebhookDto {
  @ApiProperty({ example: 'My Project Webhook' })
  @IsString()
  name!: string;

  @ApiProperty({
    enum: JiraWebhookEvent,
    isArray: true,
    example: [JiraWebhookEvent.ISSUE_CREATED, JiraWebhookEvent.ISSUE_UPDATED],
  })
  @IsArray()
  @IsEnum(JiraWebhookEvent, { each: true })
  events!: JiraWebhookEvent[];

  @ApiPropertyOptional({ example: 'PROJ', description: 'Scope to a project key (null = all projects)' })
  @IsOptional()
  @IsString()
  projectKey?: string;
}

export class UpdateWebhookDto {
  @ApiPropertyOptional({ example: 'Renamed Webhook' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    enum: JiraWebhookEvent,
    isArray: true,
    example: [JiraWebhookEvent.ISSUE_CREATED],
  })
  @IsOptional()
  @IsArray()
  @IsEnum(JiraWebhookEvent, { each: true })
  events?: JiraWebhookEvent[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ example: 'PROJ' })
  @IsOptional()
  @IsString()
  projectKey?: string;
}
