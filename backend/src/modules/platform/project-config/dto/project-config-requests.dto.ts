import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, IsArray, IsInt, Min, Max, IsOptional } from 'class-validator';
import { ScoringRule } from '../../../workspace/templates/entities/template.entity';

export class RollbackConfigDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'The UUID of the historical version to roll back to.',
  })
  @IsUUID()
  versionId!: string;
}

export class TestRulesDto {
  @ApiProperty({
    description: 'Array of scoring rules to dry-run against recent tickets.',
    type: 'array',
    items: { type: 'object' }, // ScoringRule is complex, using object for now or could import it
  })
  @IsArray()
  rules!: ScoringRule[];

  @ApiProperty({
    example: 10,
    description: 'Number of recent tickets to use for testing (max 20).',
    required: false,
    default: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
