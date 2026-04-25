import { IsOptional, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class TriggerJiraSyncDto {
  @ApiPropertyOptional({
    example: true,
    description: 'When true, fetches all tickets regardless of last-updated time. Default is incremental (last 3 min).',
  })
  @IsOptional()
  @IsBoolean()
  fullSync?: boolean;
}
