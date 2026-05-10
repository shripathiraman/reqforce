import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Refresh Token DTO
 *
 * Used for refreshing access tokens (POST /api/v1/auth/refresh).
 *
 * Per backend.md Section 8.1:
 * - New refresh token issued on each refresh call
 * - Old refresh token invalidated (rotation)
 */
export class RefreshTokenDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIs...',
    description: 'Refresh token received during login or previous refresh',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
