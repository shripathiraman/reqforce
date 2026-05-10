import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class FeedbackDto {
  @ApiProperty({ example: 'positive', enum: ['positive', 'negative'] })
  @IsEnum(['positive', 'negative'])
  rating!: 'positive' | 'negative';

  @ApiPropertyOptional({ example: 'The explanation was clear and helpful.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
