import { SetMetadata } from '@nestjs/common';

/**
 * Roles Decorator
 *
 * Use on controller methods or classes to restrict access to specific roles.
 * Works in conjunction with RolesGuard.
 *
 * Available roles (per backend.md Section 8.1):
 *   - admin: full system access
 *   - qa_lead: approve/reject test cases, manage generation
 *   - qa_tester: generate test cases, use chatbot
 *   - viewer: read-only access to test cases and dashboards
 *
 * @example
 *   @Roles('admin', 'qa_lead')
 *   @Get('/users')
 *   findAll() { ... }
 */
export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
