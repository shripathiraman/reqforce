import { registerAs } from '@nestjs/config';

export const jwtConfig = registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET || 'default-dev-secret-change-in-production',
  accessExpiry: parseInt(process.env.JWT_ACCESS_EXPIRY || '900', 10), // 15 minutes
  refreshExpiry: parseInt(process.env.JWT_REFRESH_EXPIRY || '604800', 10), // 7 days
  algorithm: 'HS256' as const,
}));

export interface JwtConfig {
  secret: string;
  accessExpiry: number;
  refreshExpiry: number;
  algorithm: 'HS256';
}
