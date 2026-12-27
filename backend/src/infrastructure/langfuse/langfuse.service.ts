import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Langfuse from 'langfuse';

export interface TraceOptions {
  name: string;
  userId?: string;
  sessionId?: string;
  input?: any;
  output?: any;
  metadata?: Record<string, any>;
}

export interface SpanOptions {
  name: string;
  traceId: string;
  input?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface GenerationOptions {
  name: string;
  traceId: string;
  model: string;
  input: string | object;
  output?: string | object;
  usage?: { input: number; output: number; total?: number };
  metadata?: Record<string, any>;
}

/**
 * LangfuseService — wraps the Langfuse SDK for workflow trace logging.
 * All LLM calls, node transitions, scoring events, and HITL decisions
 * are traced here for full observability.
 *
 * Falls back gracefully when LANGFUSE_SECRET_KEY is not configured
 * (development / no-trace mode).
 */
@Injectable()
export class LangfuseService implements OnModuleDestroy {
  private readonly logger = new Logger(LangfuseService.name);
  private client: Langfuse | null = null;
  private readonly enabled: boolean;
  private activeSpans = new Map<string, any>();

  constructor(private readonly configService: ConfigService) {
    const secretKey = configService.get<string>('LANGFUSE_SECRET_KEY');
    const publicKey = configService.get<string>('LANGFUSE_PUBLIC_KEY');
    const host = configService.get<string>('LANGFUSE_HOST', 'https://cloud.langfuse.com');

    this.enabled = Boolean(secretKey && publicKey);

    if (this.enabled) {
      this.client = new Langfuse({ secretKey, publicKey, baseUrl: host });
      this.logger.log('Langfuse tracing enabled');
    } else {
      this.logger.warn('Langfuse tracing DISABLED (LANGFUSE_SECRET_KEY not set)');
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.shutdownAsync();
    }
  }

  /**
   * Create a new top-level trace (represents one end-to-end workflow run).
   * Returns the traceId so subsequent spans can reference it.
   */
  trace(options: TraceOptions): string {
    if (!this.client) return 'no-trace';
    try {
      const trace = this.client.trace({
        name: options.name,
        userId: options.userId,
        sessionId: options.sessionId,
        input: options.input,
        output: options.output,
        metadata: options.metadata,
      });
      return trace.id;
    } catch (err: any) {
      this.logger.warn(`Langfuse trace failed: ${err.message}`);
      return 'no-trace';
    }
  }

  /**
   * Create a span within an existing trace (workflow node execution).
   */
  span(options: SpanOptions): string {
    if (!this.client) return 'no-span';
    try {
      const span = this.client.span({
        name: options.name,
        traceId: options.traceId,
        input: options.input,
        metadata: options.metadata,
      });
      this.activeSpans.set(span.id, span);
      return span.id;
    } catch (err: any) {
      this.logger.warn(`Langfuse span failed: ${err.message}`);
      return 'no-span';
    }
  }

  /**
   * End an active span.
   */
  endSpan(spanId: string, options?: { output?: any; metadata?: Record<string, any>; level?: 'DEBUG' | 'DEFAULT' | 'WARNING' | 'ERROR'; statusMessage?: string }): void {
    if (!this.client || spanId === 'no-span') return;
    try {
      const span = this.activeSpans.get(spanId);
      if (span) {
        span.end({
          output: options?.output,
          metadata: options?.metadata,
          level: options?.level,
          statusMessage: options?.statusMessage,
        });
        this.activeSpans.delete(spanId);
      }
    } catch (err: any) {
      this.logger.warn(`Langfuse endSpan failed: ${err.message}`);
    }
  }

  /**
   * Log an LLM generation event (model, tokens, cost).
   */
  generation(options: GenerationOptions): string {
    if (!this.client) return 'no-generation';
    try {
      const gen = this.client.generation({
        name: options.name,
        traceId: options.traceId,
        model: options.model,
        input: options.input,
        output: options.output,
        usage: options.usage
          ? { input: options.usage.input, output: options.usage.output, total: options.usage.total }
          : undefined,
        metadata: options.metadata,
      });
      return gen.id;
    } catch (err: any) {
      this.logger.warn(`Langfuse generation failed: ${err.message}`);
      return 'no-generation';
    }
  }

  /**
   * Log a discrete event (HITL decision, workflow transition, error).
   */
  event(traceId: string, name: string, metadata?: Record<string, any>): void {
    if (!this.client) return;
    try {
      this.client.event({ name, traceId, metadata });
    } catch (err: any) {
      this.logger.warn(`Langfuse event failed: ${err.message}`);
    }
  }

  /**
   * Log a score against a trace (e.g., requirement score, eval score).
   */
  score(traceId: string, name: string, value: number, comment?: string): void {
    if (!this.client) return;
    try {
      this.client.score({ traceId, name, value, comment });
    } catch (err: any) {
      this.logger.warn(`Langfuse score failed: ${err.message}`);
    }
  }

  /** Flush all pending events synchronously (useful in tests or shutdown). */
  async flush(): Promise<void> {
    if (this.client) {
      await this.client.flushAsync();
    }
  }

  /**
   * Fetch a prompt from Langfuse Prompt Management.
   * Caching is handled internally by the SDK if configured.
   */
  async getPrompt(name: string, versionOrTag?: string | number): Promise<any> {
    if (!this.client) return null;
    try {
      if (typeof versionOrTag === 'number') {
        return await this.client.getPrompt(name, versionOrTag);
      }
      return await this.client.getPrompt(name, undefined, { label: versionOrTag });
    } catch (err: any) {
      this.logger.warn(`Langfuse getPrompt failed for '${name}': ${err.message}`);
      return null;
    }
  }

  /**
   * Create or update a prompt version in Langfuse.
   */
  async createPrompt(options: {
    name: string;
    prompt: string;
    config?: Record<string, any>;
    labels?: string[];
    type?: 'chat' | 'text';
  }): Promise<void> {
    if (!this.client) {
      this.logger.warn('Langfuse client not initialized; cannot create prompt');
      return;
    }
    try {
      const body: any = {
        name: options.name,
        prompt: options.prompt,
        config: options.config,
        labels: options.labels,
        type: options.type ?? 'text',
      };
      await this.client.createPrompt(body);
      this.logger.log(`Created new prompt version for '${options.name}' in Langfuse`);
    } catch (err: any) {
      this.logger.error(`Langfuse createPrompt failed for '${options.name}': ${err.message}`);
      throw err;
    }
  }
}
