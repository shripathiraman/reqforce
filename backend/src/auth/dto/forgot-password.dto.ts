import { IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Forgot Password DTO
 *
 * Used for password reset request (POST /api/v1/auth/forgot-password).
 */
export class ForgotPasswordDto {
  @ApiProperty({ example: 'user@company.com', description: 'Email address of the account to reset' })
  @IsEmail()
  email!: string;
}
