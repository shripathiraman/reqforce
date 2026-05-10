import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsEnum,
  IsOptional,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../entities/user.entity';

export type SetupMethod = 'temp_password' | 'send_email';

/**
 * Create User DTO
 *
 * Used for admin-created accounts (POST /api/v1/users).
 * When setupMethod is 'temp_password', a secure password is auto-generated
 * and returned once in the response.
 */
export class CreateUserDto {
  @ApiProperty({ example: 'john.doe@company.com' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: 'SecureP@ssw0rd!', minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ enum: UserRole, default: UserRole.QA_TESTER })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: ['temp_password', 'send_email'], default: 'temp_password' })
  @IsOptional()
  @IsEnum(['temp_password', 'send_email'])
  setupMethod?: SetupMethod;

  @ApiPropertyOptional({ example: true, description: 'Force user to change password on first login' })
  @IsOptional()
  requirePasswordReset?: boolean;
}
