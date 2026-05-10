import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ModuleCoverageSummaryDto {
  @ApiProperty({ example: 'Authentication' })
  name!: string;

  @ApiProperty({ example: 10 })
  totalTickets!: number;

  @ApiProperty({ example: 8 })
  coveredCount!: number;

  @ApiProperty({ example: 1 })
  partialCount!: number;

  @ApiProperty({ example: 1 })
  missingCount!: number;

  @ApiProperty({ example: 85 })
  score!: number;
}

export class CoverageSummaryResponseDto {
  @ApiProperty({ type: [ModuleCoverageSummaryDto] })
  modules!: ModuleCoverageSummaryDto[];
}

export class GapAnalysisDto {
  @ApiProperty({ example: ['AC 3: User must be able to reset password'] })
  missingCriteria!: string[];

  @ApiProperty({ example: ['Password reset with expired token'] })
  missingEdgeCases!: string[];

  @ApiProperty({ example: ['Rate limiting on login attempts'] })
  missingNFR!: string[];

  @ApiProperty({ enum: ['high', 'medium', 'low'], example: 'medium' })
  riskLevel!: string;
}

export class TicketCoverageResponseDto {
  @ApiProperty({ example: 'PROJ-123' })
  ticketId!: string;

  @ApiProperty({ example: 'User Login' })
  title!: string;

  @ApiProperty({ example: 'High' })
  priority!: string;

  @ApiProperty({ example: 'Authentication' })
  module!: string;

  @ApiProperty({ example: 3 })
  testCount!: number;

  @ApiProperty({ example: 5 })
  expectedCount!: number;

  @ApiProperty({ example: 60 })
  score!: number;

  @ApiProperty({ enum: ['covered', 'partial', 'missing'], example: 'partial' })
  status!: string;

  @ApiPropertyOptional({ type: GapAnalysisDto })
  gaps?: GapAnalysisDto | null;
}
