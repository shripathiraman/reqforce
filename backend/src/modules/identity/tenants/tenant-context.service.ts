import { Injectable, Scope } from '@nestjs/common';

/**
 * REQUEST-scoped service that holds the tenant ID for the current HTTP request.
 * Injected via TenantMiddleware on every request. All repository calls that
 * need tenant isolation should call getTenantId() here.
 */
@Injectable({ scope: Scope.REQUEST })
export class TenantContextService {
  private tenantId: string | null = null;

  setTenantId(id: string): void {
    this.tenantId = id;
  }

  getTenantId(): string {
    if (!this.tenantId) {
      throw new Error('TenantContext not set — ensure TenantMiddleware is applied');
    }
    return this.tenantId;
  }

  getTenantIdOrNull(): string | null {
    return this.tenantId;
  }

  hasTenant(): boolean {
    return this.tenantId !== null;
  }
}
