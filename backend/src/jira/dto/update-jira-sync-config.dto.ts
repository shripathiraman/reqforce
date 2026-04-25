import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateJiraSyncConfigDto {
  @ApiPropertyOptional({ example: 'auto', description: 'Per-project sync mode' })
  @IsOptional()
  @IsIn(['auto', 'manual'])
  syncMode?: 'auto' | 'manual';

  @ApiPropertyOptional({ example: ['Story', 'Task'], description: 'Issue types to monitor' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  issueTypes?: string[];

  @ApiPropertyOptional({ example: ['Ready for Testing', 'In Review'], description: 'Statuses that trigger test generation' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  statusTriggers?: string[];

  @ApiPropertyOptional({ example: ['summary', 'description'], description: 'Fields to extract and send to LLM' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fieldsToExtract?: string[];
}
