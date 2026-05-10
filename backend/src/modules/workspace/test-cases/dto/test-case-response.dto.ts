import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TestCaseType, TestCasePriority, TestCaseStatus } from '../../../pipeline/generator/entities/test-case.entity';

export class TestStepResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 1 })
  stepNumber!: number;

  @ApiProperty({ example: 'Navigate to the login page' })
  action!: string;

  @ApiPropertyOptional({ example: 'URL: /login', nullable: true })
  inputData!: string | null;

  @ApiProperty({ example: 'Login page loads with email and password fields' })
  expectedResult!: string;

  @ApiPropertyOptional({ example: 'User is not authenticated', nullable: true })
  precondition!: string | null;
}

export class TestCaseResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 101, description: 'Incremental Test Case ID' })
  testCaseId!: number;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  ticketId!: string;

  @ApiProperty({ example: 'Verify successful OAuth2 login with Google' })
  title!: string;

  @ApiPropertyOptional({ example: 'Authentication', nullable: true })
  module!: string | null;

  @ApiProperty({ enum: TestCaseType, example: TestCaseType.POSITIVE })
  type!: TestCaseType;

  @ApiProperty({ enum: TestCasePriority, example: TestCasePriority.HIGH })
  priority!: TestCasePriority;

  @ApiProperty({ enum: TestCaseStatus, example: TestCaseStatus.PENDING_REVIEW })
  status!: TestCaseStatus;

  @ApiPropertyOptional({ example: ['oauth2', 'login', 'google'], nullable: true })
  tags!: string[] | null;

  @ApiPropertyOptional({ example: 'PROJ-123', nullable: true })
  traceabilityLink!: string | null;

  @ApiPropertyOptional({ example: 'gpt-4o', nullable: true })
  generatedByModel!: string | null;

  @ApiPropertyOptional({ example: 'openai', nullable: true })
  generatedByProvider!: string | null;

  @ApiProperty({ example: 1250 })
  tokensInput!: number;

  @ApiProperty({ example: 850 })
  tokensOutput!: number;

  @ApiProperty({ example: 0.0042 })
  generationCost!: number;

  @ApiPropertyOptional({ example: 'Does not cover edge cases', nullable: true })
  rejectionReason!: string | null;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-04-16T15:30:00.000Z' })
  updatedAt!: Date;

  @ApiProperty({ example: '00000000-0000-0000-0000-000000000001' })
  tenantId!: string;
}

export class TestCaseWithStepsResponseDto extends TestCaseResponseDto {
  @ApiProperty({ type: [TestStepResponseDto] })
  steps!: TestStepResponseDto[];
}

export class PaginatedTestCasesResponseDto {
  @ApiProperty({ type: [TestCaseResponseDto] })
  data!: TestCaseResponseDto[];

  @ApiProperty({
    example: { page: 1, pageSize: 20, total: 256, totalPages: 13 },
  })
  pagination!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class BulkActionResponseDto {
  @ApiProperty({ example: 3, description: 'Number of successfully processed items' })
  successCount!: number;

  @ApiProperty({ example: 0, description: 'Number of failed items' })
  failureCount!: number;

  @ApiPropertyOptional({
    example: [{ id: 'uuid', error: 'Invalid status transition' }],
    description: 'Details of any failures',
  })
  failures?: { id: string; error: string }[];
}
