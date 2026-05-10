import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ComponentHealthDto {
  @ApiProperty({ example: 'up', enum: ['up', 'down'] })
  status!: string;

  @ApiPropertyOptional({ example: 12, description: 'Response latency in milliseconds' })
  latencyMs?: number;

  @ApiPropertyOptional({ example: 'Connection successful' })
  message?: string;
}

export class HealthChecksDto {
  @ApiProperty({ type: ComponentHealthDto })
  database!: ComponentHealthDto;

  @ApiProperty({ type: ComponentHealthDto })
  redis!: ComponentHealthDto;

  @ApiProperty({ type: ComponentHealthDto, description: 'Primary LLM provider health' })
  primary!: ComponentHealthDto;

  @ApiProperty({ type: ComponentHealthDto, description: 'Fallback LLM provider health' })
  fallback!: ComponentHealthDto;

  @ApiProperty({ type: ComponentHealthDto, description: 'Evaluation sidecar (DeepEval) health' })
  deepeval!: ComponentHealthDto;
}

export class HealthResponseDto {
  @ApiProperty({ example: 'healthy', enum: ['healthy', 'degraded', 'unhealthy'] })
  status!: string;

  @ApiProperty({ example: 3600, description: 'Uptime in seconds' })
  uptime!: number;

  @ApiProperty({ example: '1.0.0' })
  version!: string;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ type: HealthChecksDto })
  checks!: HealthChecksDto;
}

export class LivenessResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: string;
}

export class ReadinessResponseDto {
  @ApiProperty({ example: 'ready', enum: ['ready', 'not_ready'] })
  status!: string;

  @ApiProperty({ example: 'up', enum: ['up', 'down'] })
  database!: string;
}
