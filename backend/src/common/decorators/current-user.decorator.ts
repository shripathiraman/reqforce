import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Current User Decorator
 *
 * Extracts the authenticated user from the request object (set by JwtAuthGuard).
 * Can optionally extract a specific property from the user payload.
 *
 * @example
 *   // Get full user payload
 *   @Get('/me')
 *   getProfile(@CurrentUser() user: JwtPayload) { return user; }
 *
 *   // Get specific field
 *   @Get('/my-tickets')
 *   getTickets(@CurrentUser('sub') userId: string) { ... }
 */
export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      return null;
    }

    return data ? user[data] : user;
  },
);
