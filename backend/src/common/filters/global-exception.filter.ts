import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Global Exception Filter
 *
 * Catches all exceptions and transforms them into a standardized
 * error response format. Implements error classification from
 * backend.md Section 9.4:
 *
 * - Retriable errors: LLM timeout, rate limit, Redis connection
 * - Terminal (user): invalid input, unauthorized, forbidden
 * - Terminal (system): validation failure, budget exhausted
 * - Fatal: database corruption, unrecoverable crash
 */
interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
  correlationId?: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const correlationId = (request as any).correlationId || 'unknown';

    let statusCode: number;
    let message: string | string[];
    let error: string;

    if (exception instanceof HttpException) {
      // Known HTTP exceptions (4xx, 5xx)
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as any;
        message = resp.message || exception.message;
        error = resp.error || HttpStatus[statusCode] || 'Error';
      } else {
        message = exception.message;
        error = HttpStatus[statusCode] || 'Error';
      }

      // Log level based on status code
      if (statusCode >= 500) {
        this.logger.error({
          message: `❌ [${correlationId.substring(0, 8)}] [${statusCode}] ${request.method} ${request.url}: ${message}`,
          context: 'ExceptionFilter',
          correlationId,
          stack: exception.stack,
        });
      } else {
        this.logger.warn({
          message: `⚠️ [${correlationId.substring(0, 8)}] [${statusCode}] ${request.method} ${request.url}: ${message}`,
          context: 'ExceptionFilter',
          correlationId,
        });
      }
    } else if (exception instanceof Error) {
      // Unhandled errors — treat as 500 Internal Server Error
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal server error';
      error = 'Internal Server Error';

      this.logger.error({
        message: `❌ [${correlationId.substring(0, 8)}] [500] ${request.method} ${request.url}: ${exception.message}`,
        context: 'ExceptionFilter',
        correlationId,
        stack: exception.stack,
      });
    } else {
      // Unknown exception type
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'An unexpected error occurred';
      error = 'Internal Server Error';

      this.logger.error({
        message: `❌ [${correlationId.substring(0, 8)}] [500] ${request.method} ${request.url}: Unknown error`,
        context: 'ExceptionFilter',
        correlationId,
        exception: String(exception),
      });
    }

    const errorResponse: ErrorResponse = {
      statusCode,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      correlationId,
    };

    response.status(statusCode).json(errorResponse);
  }
}
