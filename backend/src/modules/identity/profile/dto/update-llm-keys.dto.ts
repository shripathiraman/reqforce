import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateMyLlmKeysDto {
  @ApiPropertyOptional({
    description: 'Personal API key for the org primary provider. Empty string clears it; omitted keeps current value.',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  primaryLlmApiKey?: string;

  @ApiPropertyOptional({
    description: 'Personal API key for the org fallback provider. Empty string clears it; omitted keeps current value.',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  fallbackLlmApiKey?: string;
}
