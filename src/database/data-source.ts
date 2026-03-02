import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { ALL_ENTITIES } from './entities';

// Load environment variables for CLI usage
dotenv.config();

/**
 * TypeORM DataSource — used by the CLI for migrations
 *
 * Run commands (local dev, via ts-node):
 *   npm run migration:generate src/database/migrations/MigrationName
 *   npm run migration:run
 *   npm run migration:revert
 *
 * Run commands (Docker / prod, compiled JS):
 *   npm run migration:run:prod
 *   npm run migration:revert:prod
 *
 * The migrations path auto-detects whether we are running from compiled JS
 * (dist/) or TypeScript source (src/) so the same data-source file works
 * in both local and production contexts.
 */
const isCompiled = __filename.endsWith('.js');
const migrationsPath = isCompiled
  ? 'dist/database/migrations/*.js'
  : 'src/database/migrations/!(*.spec).ts';

const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'powervision',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  ssl:
    process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: process.env.NODE_ENV === 'production' }
      : false,
  entities: ALL_ENTITIES,
  migrations: [migrationsPath],
  synchronize: false,
  logging: false,
});

export default AppDataSource;
