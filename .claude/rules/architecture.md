# Architecture Quick Reference

## Project Structure

```
src/config/           # registerAs('namespace') pattern
src/common/           # Decorators, guards, interceptors, pipes, filters, DTOs
src/database/entities/ # 40 entities (extend BaseEntity) — barrel: entities/index.ts
src/modules/          # 26 feature modules (controller + service + DTOs)
src/integrations/     # 6 Azure SDK wrappers (dev stubs + prod)
src/infrastructure/   # Redis cache + BullMQ queues (5 queues, 5 processors)
```

## Config Namespaces (use these, never process.env)

- `app.*` — nodeEnv, port, url, jwtSecret, jwtAccessExpiry, jwtRefreshExpiry, throttle, allowedOrigins
- `database.*` — host, port, database, username, password, ssl, pool
- `redis.*` — host, port, password, tls, db
- `azure.*` — keyVault.url, signalR/blob/communication connectionStrings, appInsights

## Global Providers (no @UseGuards needed)

- APP_GUARD: JwtAuthGuard, RolesGuard, ThrottleBehindLoginGuard
- APP_INTERCEPTOR: TransformInterceptor, LoggingInterceptor, CacheInterceptor
- APP_FILTER: GlobalExceptionFilter
- All endpoints require auth by default. Use `@Public()` to opt out.

Full architecture: docs/CODEMAPS/INDEX.md
