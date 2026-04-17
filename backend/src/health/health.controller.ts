import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthService } from './health.service';
import { Public } from '../common/decorators/public.decorator';
import { HealthResponseDto, LivenessResponseDto, ReadinessResponseDto } from './dto/health-response.dto';

/**
 * Health Controller
 *
 * System health endpoints (per backend.md Section 3.9).
 * All endpoints are public (no auth required).
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * GET /api/v1/health — Full health check
   */
  @Public()
  @Get()
  @ApiOperation({ summary: 'Full system health check (DB, Redis, LLM providers)', description: 'Returns individual health status for each infrastructure component: PostgreSQL database, Redis cache, and each configured LLM provider. Overall status is \"healthy\" only if all components are up.' })
  @ApiResponse({ status: 200, description: 'System health status', type: HealthResponseDto })
  async getHealth() {
    return this.healthService.getHealth();
  }

  /**
   * GET /api/v1/health/live — Liveness probe (k8s)
   */
  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe', description: 'Returns a minimal response indicating the process is running. Suitable for Kubernetes liveness probes. Does not check any external dependencies.' })
  @ApiResponse({ status: 200, description: 'Service is alive', type: LivenessResponseDto })
  async getLiveness() {
    return this.healthService.getLiveness();
  }

  /**
   * GET /api/v1/health/ready — Readiness probe (k8s)
   */
  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (checks database)', description: 'Checks if the service can accept traffic by verifying database connectivity. Suitable for Kubernetes readiness probes.' })
  @ApiResponse({ status: 200, description: 'Service readiness status', type: ReadinessResponseDto })
  @ApiResponse({ status: 503, description: 'Service is not ready (database unreachable)' })
  async getReadiness() {
    return this.healthService.getReadiness();
  }
}
