import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Global exception filter for consistent error responses
 * Sanitizes error messages in production (no PII leakage)
 */
@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(private readonly configService: ConfigService) {}

  async catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const message =
      exception instanceof HttpException ? exception.message : 'Internal server error';
    const errorResponse = exception instanceof HttpException ? exception.getResponse() : null;

    // Log error (include stack trace in non-production)
    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : exception,
      );
    } else {
      this.logger.warn(`${request.method} ${request.url}: ${message}`);
    }

    // Sanitize error response in production
    const isDevelopment = this.configService.get<string>('app.nodeEnv') === 'development';

    await response.status(status).send({
      statusCode: status,
      message: isDevelopment ? message : status >= 500 ? 'Internal server error' : message,
      error:
        isDevelopment && typeof errorResponse === 'object' && errorResponse !== null
          ? errorResponse
          : undefined,
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: request.id,
    });
  }
}
