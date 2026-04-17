import { IsArray, IsEnum, IsOptional, IsString, ArrayMinSize } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum BulkActionType {
  APPROVE = 'approve',
  REJECT = 'reject',
  REGENERATE = 'regenerate',
}

/**
 * Bulk Action DTO
 *
 * Used for bulk approve/reject/regenerate (POST /api/v1/test-cases/bulk-action).
 * Per backend.md Section 3.5.
 */
export class BulkActionDto {
  @ApiProperty({
    example: ['uuid-1', 'uuid-2', 'uuid-3'],
    description: 'Array of test case IDs',
  })
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  testCaseIds!: string[];

  @ApiProperty({ enum: BulkActionType })
  @IsEnum(BulkActionType)
  action!: BulkActionType;

  @ApiPropertyOptional({
    example: 'Does not meet quality standards',
    description: 'Required when action is "reject"',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
