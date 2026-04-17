import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';

/**
 * Tracing Interceptor
 *
 * Placeholder for OpenTelemetry distributed tracing integration.
 * In Stage 1, it logs trace-like information (module, handler, duration).
 * In Stage 2+, this will create proper OpenTelemetry spans.
 *
 * Trace structure (per backend.md Section 9.3):
 *   Request → Jira Poll → Parser → Generator → Notification
 */
@Injectable()
export class TracingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Tracing');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const className = context.getClass().name;
    const handlerName = context.getHandler().name;
    const spanName = `${className}.${handlerName}`;
    const startTime = Date.now();

    // In Stage 2+, replace with OpenTelemetry span creation:
    // const tracer = trace.getTracer('testgen-backend');
    // const span = tracer.startSpan(spanName);

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          this.logger.debug({
            message: `Span completed: ${spanName}`,
            span: spanName,
            duration,
            status: 'ok',
          });
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          this.logger.warn({
            message: `Span failed: ${spanName}`,
            span: spanName,
            duration,
            status: 'error',
            error: error.message,
          });
        },
      }),
    );
  }
}
