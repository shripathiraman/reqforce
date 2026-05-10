import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Reject Test Case DTO
 *
 * Used for rejecting a test case with a reason (POST /api/v1/test-cases/:id/reject).
 */
export class RejectTestCaseDto {
  @ApiProperty({
    example: 'Test steps do not adequately cover the negative scenario for expired sessions.',
    description: 'Reason for rejecting the test case',
  })
  @IsString()
  @MinLength(10)
  reason!: string;
}
