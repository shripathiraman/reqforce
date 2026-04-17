import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import { Request } from 'express';

/**
 * Logging Interceptor
 *
 * Injects a correlation ID into every request and logs:
 * - Request: method, path, correlation ID, user ID (if authenticated)
 * - Response: status code, duration in milliseconds
 *
 * Correlation ID is propagated via `request.correlationId` for
 * downstream services and LLM calls to reference.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse();
    const { method, url, body } = request;

    // Generate or use existing correlation ID
    const correlationId =
      (request.headers['x-correlation-id'] as string) || uuidv4();
    (request as any).correlationId = correlationId;

    // Set correlation ID on response header
    response.setHeader('x-correlation-id', correlationId);

    const userId = (request as any).user?.sub || 'anonymous';
    const startTime = Date.now();

    // Log request
    this.logger.log({
      message: `🌐 [${correlationId.substring(0, 8)}] → ${method} ${url}`,
      context: 'HTTP',
      correlationId,
      userId,
      body: this.sanitizeBody(body),
    });

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          const statusIcon = response.statusCode >= 400 ? '❌' : '✅';
          
          this.logger.log({
            message: `${statusIcon} [${correlationId.substring(0, 8)}] ← ${method} ${url} ${response.statusCode} [${duration}ms]`,
            context: 'HTTP',
            correlationId,
            userId,
            duration,
            statusCode: response.statusCode,
          });
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          const statusCode = error.status || 500;
          
          this.logger.error({
            message: `❌ [${correlationId.substring(0, 8)}] ← ${method} ${url} ${statusCode} [${duration}ms]`,
            context: 'HTTP',
            correlationId,
            userId,
            duration,
            error: error.message,
            stack: error.stack,
          });
        },
      }),
    );
  }

  /**
   * Remove sensitive fields from request body before logging.
   */
  private sanitizeBody(body: any): any {
    if (!body || typeof body !== 'object') return body;

    const sanitized = { ...body };
    const sensitiveFields = ['password', 'token', 'apiToken', 'jiraToken', 'accessToken', 'refreshToken'];

    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '***REDACTED***';
      }
    }

    return sanitized;
  }
}
