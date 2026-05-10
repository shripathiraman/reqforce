import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { TenantContextService } from './tenant-context.service';

/**
 * Extracts the tenant ID from the JWT payload (already decoded by JwtAuthGuard)
 * and stores it in the request-scoped TenantContextService.
 *
 * Falls back to a system-level "default" tenant for public/health routes that
 * don't carry a JWT. All protected routes will have tenantId set by the time
 * business logic runs.
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TenantMiddleware.name);

  constructor(private readonly tenantCtx: TenantContextService) {}

  use(req: Request & { user?: any }, _res: Response, next: NextFunction): void {
    const tenantId: string | undefined =
      // JWT-decoded user payload (set by JwtAuthGuard/JwtStrategy)
      req.user?.tenantId ??
      // Explicit header (for service-to-service calls)
      (req.headers['x-tenant-id'] as string | undefined);

    if (tenantId) {
      this.tenantCtx.setTenantId(tenantId);
      this.logger.verbose(`Tenant context set: ${tenantId}`);
    }
    // No tenantId on public routes is fine — services that need it will throw

    next();
  }
}
