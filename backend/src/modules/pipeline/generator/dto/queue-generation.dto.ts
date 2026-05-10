import { IsArray, IsOptional, IsEnum, IsString, ArrayMinSize } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Queue Generation DTO
 *
 * Used for approving tickets for generation (POST /api/v1/generation/queue).
 * Per backend.md Section 3.4.
 */
export class QueueGenerationDto {
  @ApiProperty({
    example: ['uuid-1', 'uuid-2'],
    description: 'Array of ticket IDs to generate test cases for',
  })
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  ticketIds!: string[];

  @ApiPropertyOptional({
    description: 'Generation options',
    example: {
      testCaseTypes: ['positive', 'negative', 'boundary', 'edge_case'],
      priority: 'normal',
    },
  })
  @IsOptional()
  options?: {
    testCaseTypes?: string[];
    priority?: 'normal' | 'high';
  };
}
