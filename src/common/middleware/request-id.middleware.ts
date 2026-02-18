import { Injectable, NestMiddleware } from '@nestjs/common';
import { FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';

/**
 * Request ID middleware adds unique UUID to each request
 * Useful for distributed tracing and log correlation
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: FastifyRequest['raw'], res: FastifyReply['raw'], next: () => void) {
    const requestId = randomUUID();
    (req as unknown as { id: string }).id = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  }
}
