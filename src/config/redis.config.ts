import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => {
  const tls = process.env.REDIS_TLS === 'true';

  if (process.env.NODE_ENV === 'production' && !tls) {
    throw new Error('REDIS_TLS must be enabled in production');
  }

  return {
    enabled: !!process.env.REDIS_HOST,
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    tls: tls ? {} : undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
  };
});
