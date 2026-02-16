# Setup Guide

## Prerequisites

- **Node.js**: 24.11.1 (use `nvm use`)
- **npm**: 10.x or higher
- **PostgreSQL**: 16+ (local Docker or Azure Database for PostgreSQL)
- **Redis**: 7+ (local Docker or Azure Cache for Redis)
- **Git**: Latest version

## Quick Start

### 1. Install Dependencies

```bash
cd powervision-backend
nvm use
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```bash
# Application
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000

# PostgreSQL Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=powervision
DB_USER=postgres
DB_PASSWORD=your-password
DB_SSL=false
DB_POOL_MAX=10
DB_POOL_MIN=2

# Redis (Cache + BullMQ)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_TLS=false
REDIS_DB=0

# JWT
JWT_SECRET=your-dev-secret-key
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Rate Limiting
THROTTLE_TTL=60000
THROTTLE_LIMIT=100

# CORS
ALLOWED_ORIGINS=http://localhost:3001
```

### 3. Start Database (Docker)

```bash
docker compose up -d postgres redis
```

This starts PostgreSQL 16 (`localhost:5432`, password: `localdev`) and Redis 7 (`localhost:6379`).

### 4. Seed Database

```bash
npm run db:seed
```

This seeds default roles, permissions, and problem categories.

### 5. Start Dev Server

```bash
npm run start:dev
```

- API: [http://localhost:3000](http://localhost:3000)
- Swagger: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)
- Health: [http://localhost:3000/health](http://localhost:3000/health)

Dev mode uses `synchronize: true` — TypeORM auto-syncs entity changes to the database schema.

## Azure Services (Optional for Development)

Azure services have dev stubs that work without credentials. To enable real Azure services:

```bash
# Entra ID (CMS SSO)
AZURE_AD_CLIENT_ID=your-client-id
AZURE_AD_CLIENT_SECRET=your-secret
AZURE_AD_TENANT_ID=your-tenant-id
AZURE_AD_REDIRECT_URI=http://localhost:3000/auth/entra/callback

# Azure Services
AZURE_KEYVAULT_URL=https://your-vault.vault.azure.net/
AZURE_SIGNALR_CONNECTION_STRING=Endpoint=https://...
AZURE_BLOB_CONNECTION_STRING=DefaultEndpointsProtocol=https;...
AZURE_COMMUNICATION_CONNECTION_STRING=endpoint=https://...
AZURE_EMAIL_SENDER=noreply@yourdomain.com
AZURE_NOTIFICATION_HUB_CONNECTION_STRING=Endpoint=sb://...
AZURE_NOTIFICATION_HUB_NAME=pv-hub

# Microsoft Graph (Calendar Sync)
MICROSOFT_GRAPH_CLIENT_ID=your-client-id
MICROSOFT_GRAPH_CLIENT_SECRET=your-secret
MICROSOFT_GRAPH_TENANT_ID=your-tenant-id

# Application Insights (APM)
APPLICATIONINSIGHTS_CONNECTION_STRING=InstrumentationKey=...

# Dead Letter Queue
AZURE_QUEUE_CONNECTION_STRING=DefaultEndpointsProtocol=https;...
```

## Database Migrations

In production, use migrations instead of `synchronize: true`:

```bash
# Generate migration from entity changes
npm run migration:generate -- src/database/migrations/AddNewColumn

# Run pending migrations
npm run migration:run

# Revert last migration
npm run migration:revert
```

## Testing

```bash
npm test                   # All 1,180 tests
npm run test:cov           # Coverage report (100% enforced)
npm test -- --watch        # Watch mode
npm test -- --testPathPattern=users  # Run specific module tests
```

## Docker

```bash
# Build
docker build -t powervision-backend:latest .

# Run
docker run -p 3000:3000 --env-file .env powervision-backend:latest
```

## Troubleshooting

### Database Connection Failed

- Check PostgreSQL is running: `docker ps | grep postgres`
- Verify credentials in `.env`
- Check port availability: `lsof -i :5432`

### Redis Connection Failed

- Check Redis is running: `docker ps | grep redis`
- Verify no password is needed for local: `REDIS_PASSWORD=`

### Port Already in Use

```bash
lsof -ti:3000 | xargs kill -9
```

### TypeORM Sync Errors

- Check entity decorators match PostgreSQL column types
- Valid types: `varchar`, `text`, `int`, `boolean`, `uuid`, `timestamptz`, `date`, `decimal`, `jsonb`

## Next Steps

- [Development Guide](./development.md) - Coding patterns and workflows
- [Architecture](../CODEMAPS/INDEX.md) - System architecture
- [API Reference](../API/endpoints.md) - All endpoints
