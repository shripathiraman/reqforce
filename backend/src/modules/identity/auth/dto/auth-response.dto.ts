import { ApiProperty } from '@nestjs/swagger';

export class AuthUserResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: 'User UUID' })
  id!: string;

  @ApiProperty({ example: 'john.doe@company.com' })
  email!: string;

  @ApiProperty({ example: 'John Doe' })
  name!: string;

  @ApiProperty({ example: 'qa_tester', enum: ['admin', 'qa_lead', 'qa_tester', 'viewer'] })
  role!: string;

  @ApiProperty({ example: 'active', enum: ['pending', 'active', 'inactive', 'suspended', 'deleted'] })
  status!: string;

  @ApiProperty({ example: '2026-01-15T10:30:00.000Z' })
  createdAt!: Date;
}

export class LoginResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIs...', description: 'JWT access token (short-lived)' })
  accessToken!: string;

  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIs...', description: 'JWT refresh token (long-lived, rotated on use)' })
  refreshToken!: string;

  @ApiProperty({ example: 900, description: 'Access token expiry in seconds' })
  expiresIn!: number;

  @ApiProperty({ type: AuthUserResponseDto })
  user!: AuthUserResponseDto;
}

export class RegisterResponseDto extends LoginResponseDto {}

export class RefreshResponseDto extends LoginResponseDto {}

export class ForgotPasswordResponseDto {
  @ApiProperty({ example: 'If an account with that email exists, a password reset link has been sent.' })
  message!: string;
}

export class LogoutResponseDto {
  @ApiProperty({ example: 'Logged out successfully' })
  message!: string;
}

export class UserProfileResponseDto extends AuthUserResponseDto {
  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  updatedAt!: Date;

  @ApiProperty({ example: true, description: 'Whether the user has a Jira API token stored' })
  hasJiraToken!: boolean;
}
