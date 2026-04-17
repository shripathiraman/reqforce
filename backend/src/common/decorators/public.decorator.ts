import { SetMetadata } from '@nestjs/common';

/**
 * Public Decorator
 *
 * Marks a route as publicly accessible, bypassing JWT authentication.
 * Used by JwtAuthGuard to skip token validation.
 *
 * @example
 *   @Public()
 *   @Post('/login')
 *   login(@Body() dto: LoginDto) { ... }
 */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
