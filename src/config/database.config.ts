import { registerAs } from '@nestjs/config';

/**
 * ✅ DATABASE CONFIGURATION WITH AZURE BEST PRACTICES
 *
 * Connection Pooling (Azure Best Practice #1):
 * - Reuses database connections instead of creating new ones per request
 * - Reduces latency and database load
 * - Prevents connection exhaustion
 */
export default registerAs('database', () => ({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'powervision',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true',

  // ✅ CONNECTION POOLING CONFIGURATION (Azure Best Practice)
  pool: {
    max: parseInt(process.env.DB_POOL_MAX || '20', 10),              // Maximum pool size (increased from 10 to 20)
    min: parseInt(process.env.DB_POOL_MIN || '5', 10),               // Minimum pool size (increased from 0 to 5)
    idleTimeoutMillis: parseInt(process.env.DB_POOL_IDLE_TIMEOUT || '30000', 10),  // Close idle connections after 30s
    connectionTimeoutMillis: parseInt(process.env.DB_POOL_TIMEOUT || '2000', 10),  // Timeout for acquiring connection
  },
}));
