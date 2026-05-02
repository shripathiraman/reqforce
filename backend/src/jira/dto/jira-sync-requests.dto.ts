import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { FieldAssignmentDto } from './update-jira-sync-config.dto';

export class PromptPreviewDto {
  @ApiPropertyOptional({
    description: 'Optional array of field assignments to override the stored configuration for this preview.',
    type: [FieldAssignmentDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldAssignmentDto)
  fieldsToExtract?: FieldAssignmentDto[];
}
