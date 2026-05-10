import { IsOptional, IsEnum, IsInt, IsString, Min, Max, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { GenerationJobStatus } from '../entities/generation-job.entity';

/**
 * Generation Filter DTO
 *
 * Used for filtering the generation queue (GET /api/v1/generation/queue).
 */
export class GenerationFilterDto {
  @ApiPropertyOptional({ enum: GenerationJobStatus, description: 'Filter by job status' })
  @IsOptional()
  @IsEnum(GenerationJobStatus)
  status?: GenerationJobStatus;

  @ApiPropertyOptional({ description: 'Search by ticket key or summary', example: 'TES-1' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
}
