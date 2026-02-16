import { FastifyRequest } from 'fastify';
import { JwtPayload } from '@/common/decorators';

/**
 * Authenticated request with user payload
 */
export interface AuthenticatedRequest extends FastifyRequest {
  user: JwtPayload;
}
