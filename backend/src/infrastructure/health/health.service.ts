import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { LlmService } from '../../modules/platform/llm/llm.service';

/**
 * Health Service
 *
 * System health checks for all dependencies (per backend.md Section 3.9).
 *
 * Checks:
 * - PostgreSQL connection
 * - Redis connection
 * - OpenAI API
 * - Groq API
 * - Jira API (optional)
 */
export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptime: number;
  version: string;
  timestamp: string;
  checks: {
    database: ComponentHealth;
    redis: ComponentHealth;
    primary: ComponentHealth;
    fallback: ComponentHealth;
    deepeval: ComponentHealth;
  };
}

export interface ComponentHealth {
  status: 'up' | 'down';
  latencyMs?: number;
  message?: string;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startTime = Date.now();

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly llmService: LlmService,
  ) {}

  /**
   * Run all health checks and return aggregated status.
   */
  async getHealth(): Promise<HealthStatus> {
    const [database, redis, providers, deepeval] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkLlmProviders(),
      this.checkDeepeval(),
    ]);

    const allChecks = { database, redis, ...providers, deepeval };
    const anyDown = Object.values(allChecks).some((c) => c.status === 'down');

    return {
      status: anyDown ? 'degraded' : 'healthy',
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: this.configService.get<string>('APP_VERSION', '1.0.0'),
      timestamp: new Date().toISOString(),
      checks: allChecks,
    };
  }

  /**
   * Lightweight liveness probe (for k8s /healthz).
   */
  async getLiveness(): Promise<{ status: string }> {
    return { status: 'ok' };
  }

  /**
   * Readiness probe — checks database connectivity.
   */
  async getReadiness(): Promise<{ status: string; database: string }> {
    const db = await this.checkDatabase();
    return {
      status: db.status === 'up' ? 'ready' : 'not_ready',
      database: db.status,
    };
  }

  // ─── Component Checks ─────────────────────────────────────

  private async checkDatabase(): Promise<ComponentHealth> {
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (error: any) {
      this.logger.warn(`Database health check failed: ${error.message}`);
      return { status: 'down', latencyMs: Date.now() - start, message: error.message };
    }
  }

  private async checkRedis(): Promise<ComponentHealth> {
    const start = Date.now();
    try {
      // Redis check via BullMQ connection would go here
      // For Stage 1, we just verify config is present
      const host = this.configService.get<string>('redis.host');
      if (!host) {
        return { status: 'down', message: 'Redis not configured' };
      }
      return { status: 'up', latencyMs: Date.now() - start, message: 'Config present' };
    } catch (error: any) {
      return { status: 'down', latencyMs: Date.now() - start, message: error.message };
    }
  }

  private async checkLlmProviders(): Promise<{
    primary: ComponentHealth;
    fallback: ComponentHealth;
  }> {
    const providerHealth = await this.llmService.getProvidersHealth();
    const routing = await this.llmService.getProviderRouting();

    return {
      primary: {
        status: providerHealth[routing.primary.provider] ? 'up' : 'down',
        message: providerHealth[routing.primary.provider]
          ? `${routing.primary.provider} API reachable`
          : `${routing.primary.provider} API unreachable`,
      },
      fallback: {
        status: providerHealth[routing.fallback.provider] ? 'up' : 'down',
        message: providerHealth[routing.fallback.provider]
          ? `${routing.fallback.provider} API reachable`
          : `${routing.fallback.provider} API unreachable`,
      },
    };
  }

  private async checkDeepeval(): Promise<ComponentHealth> {
    const start = Date.now();
    const baseUrl = this.configService.get<string>('EVAL_SERVICE_URL', 'http://localhost:8100');
    
    // Convert 'eval-service' host to 'localhost' if running outside docker but connecting to local app
    // However, since this runs in the backend container, 'eval-service' is correct.
    
    try {
      const response = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return { 
        status: data.status === 'ok' ? 'up' : 'down', 
        latencyMs: Date.now() - start,
        message: `Evaluation engine: ${data.engine || 'unknown'}`
      };
    } catch (error: any) {
      this.logger.warn(`DeepEval health check failed at ${baseUrl}: ${error.message}`);
      return { 
        status: 'down', 
        latencyMs: Date.now() - start, 
        message: error.message 
      };
    }
  }
}
