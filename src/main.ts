import 'dotenv/config'; // Load .env before any module-level code runs (e.g. REDIS_ENABLED const in redis.module.ts)

// ── Azure Application Insights ──────────────────────────────────────────────
// Must be imported and started BEFORE any other module so that auto-collection
// instruments NestJS/Fastify requests, dependencies, and exceptions correctly.
import * as appInsights from 'applicationinsights';

const aiConnectionString = process.env.APPINSIGHTS_CONNECTION_STRING;
if (aiConnectionString) {
  appInsights
    .setup(aiConnectionString)
    .setAutoCollectRequests(true)
    .setAutoCollectDependencies(true)
    .setAutoCollectExceptions(true)
    .setAutoCollectPerformance(true, true)
    .setAutoCollectConsole(true, true)
    .setSendLiveMetrics(false) // LiveMetrics increases noise in dev; enable per-env in overlay
    .start();
  console.warn('[AppInsights] Telemetry started');
} else {
  console.warn('[AppInsights] No connection string — telemetry disabled');
}
// ────────────────────────────────────────────────────────────────────────────

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from '@fastify/helmet';
import { AppModule } from './app.module';
import { RetryInterceptor } from './common/interceptors/retry.interceptor';

/**
 * Validate required environment variables on startup.
 * In production, missing required vars will crash the app immediately.
 * In dev, only warnings are logged.
 */
function validateEnvironmentVariables() {
  const isProduction = process.env.NODE_ENV === 'production';

  // Required variables in production
  const requiredVars = ['DB_HOST', 'DB_PASSWORD', 'JWT_SECRET', 'REDIS_HOST'];
  const missingRequired = requiredVars.filter((key) => !process.env[key]);

  if (missingRequired.length > 0) {
    const message = `Missing required environment variables: ${missingRequired.join(', ')}`;
    if (isProduction) {
      console.error(`❌ ${message}`);
      process.exit(1);
    } else {
      console.warn(`⚠️ ${message}`);
    }
  }

  // Recommended variables (warnings only)
  const recommendedVars = ['AZURE_KEYVAULT_URL'];
  const missingRecommended = recommendedVars.filter((key) => !process.env[key]);

  if (missingRecommended.length > 0) {
    console.warn(`⚠️ Recommended environment variables not set: ${missingRecommended.join(', ')}`);
  }

  // CORS validation - filter out empty strings to prevent bypass
  if (process.env.ALLOWED_ORIGINS) {
    const origins = process.env.ALLOWED_ORIGINS.split(',').filter((o) => o.trim() !== '');
    if (origins.length === 0) {
      console.warn('⚠️ ALLOWED_ORIGINS is empty - CORS will use default localhost:3001');
    }
  }
}

async function bootstrap() {
  // Validate environment before starting the app
  validateEnvironmentVariables();

  // Prevent SKIP_OTP unless explicitly permitted via OTP_BYPASS_ALLOWED=true.
  // NODE_ENV is intentionally decoupled from this guard: the dev AKS cluster
  // runs NODE_ENV=production (so Azure services work) but may still need OTP
  // bypass while the ACS custom domain / email subdomain is pending.
  // ⚠️  OTP_BYPASS_ALLOWED must NEVER be set in staging or prod overlays.
  if (process.env.SKIP_OTP === 'true' && process.env.OTP_BYPASS_ALLOWED !== 'true') {
    console.error('❌ SKIP_OTP=true is only allowed when OTP_BYPASS_ALLOWED=true');
    process.exit(1);
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true, bodyLimit: 30 * 1024 * 1024, trustProxy: true }), // 30MB limit (covers 25MB docs + multipart overhead); trustProxy required for correct client IP behind Azure App Gateway
  );

  // Multipart file uploads (for profile photo and account document endpoints).
  // Must be registered BEFORE any routes that accept file uploads.
  // fileSize is set to 25 MB to match AccountsService.MAX_DOC_SIZE.
  // Profile-photo uploads enforce their own 2 MB cap in AuthService after
  // toBuffer() — the global limit just prevents OOM on clearly oversized requests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  await app.register(require('@fastify/multipart') as Parameters<typeof app.register>[0], {
    limits: {
      fileSize: 25 * 1024 * 1024, // 25MB — matches AccountsService.MAX_DOC_SIZE
      files: 1,
    },
  });

  // Security: Helmet headers
  const isDev = process.env.NODE_ENV === 'development';
  await app.register(helmet, {
    contentSecurityPolicy: isDev
      ? false // Disable CSP in dev so Swagger UI works
      : {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'https:'],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            upgradeInsecureRequests: [],
          },
        },
  });

  // CORS - filter out empty strings to prevent bypass
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').filter((o) => o.trim() !== '') || [
    'http://localhost:3001',
  ];
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE', // v11 defaults to safe-listed only; explicitly include all REST methods
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip non-whitelisted properties
      forbidNonWhitelisted: true, // Throw error if non-whitelisted properties
      transform: true, // Auto-transform payloads to DTO instances
    }),
  );

  // ✅ RETRY INTERCEPTOR (Azure Best Practice #2)
  // Automatically retries failed requests with exponential backoff (1s, 2s, 4s)
  // Handles transient failures (5xx errors, network timeouts, rate limiting)
  app.useGlobalInterceptors(new RetryInterceptor());

  // Enable graceful shutdown hooks for AKS rolling deployments
  // Ensures BullMQ workers finish active jobs before pod termination
  app.enableShutdownHooks();

  // Swagger API documentation (local dev only — disabled in staging/production)
  if (isDev) {
    const config = new DocumentBuilder()
      .setTitle('PowerVision API')
      .setDescription('EAP Case Management System API')
      .setVersion('1.0')
      .addBearerAuth()
      // CMS
      .addTag('Health', 'Health check endpoints')
      .addTag('Auth', 'CMS authentication')
      .addTag('Users', 'User management')
      .addTag('Roles', 'Role and permission management')
      .addTag('Accounts', 'Account management')
      .addTag('Employees', 'Employee management')
      .addTag('Cases', 'Case management')
      .addTag('Sessions', 'Session management')
      .addTag('Hotline', 'Hotline call logs')
      .addTag('Critical Cases', 'Critical case management')
      .addTag('Providers', 'Provider management')
      .addTag('Screenings', 'Screening templates and responses')
      .addTag('Reports', 'Reporting endpoints')
      .addTag('Audit', 'Audit logs')
      .addTag('Category Sets', 'Issue category configuration')
      .addTag('Email Templates', 'Email template management')
      .addTag('Import', 'Bulk data import')
      .addTag('Export', 'Data export')
      .addTag('Surveys', 'Satisfaction surveys')
      .addTag('Content', 'FAQs and EAP content')
      // Mobile
      .addTag('Mobile Auth', 'Mobile employee authentication')
      .addTag('Profile', 'Mobile employee profile')
      .addTag('Booking', 'Mobile session booking')
      .addTag('Chat', 'Mobile in-app messaging')
      .addTag('Notifications', 'Mobile push notifications')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
