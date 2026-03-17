import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppCacheInterceptor } from './common/interceptors/app-cache.interceptor';
import { ClsModule } from 'nestjs-cls';
import { appConfig, databaseConfig, redisConfig, azureConfig } from './config';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionGuard } from './common/guards/permission.guard';
import { ThrottleBehindLoginGuard } from './common/guards/throttle-behind-login.guard';
import { SessionActivityGuard } from './common/guards/session-activity.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { RequestContextInterceptor } from './common/interceptors/request-context.interceptor';
import { PermissionsVersionInterceptor } from './common/interceptors/permissions-version.interceptor';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { HealthModule } from './health/health.module';
import { AuditModule } from './modules/audit/audit.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { CasesModule } from './modules/cases/cases.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { HotlineModule } from './modules/hotline/hotline.module';
import { CriticalCasesModule } from './modules/critical-cases/critical-cases.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { ReportsModule } from './modules/reports/reports.module';
import { OtpModule } from './modules/otp/otp.module';
import { RolesModule } from './modules/roles/roles.module';
import { SettingsModule } from './modules/settings/settings.module';
import { CategorySetsModule } from './modules/category-sets/category-sets.module';
import { ServiceCodesModule } from './modules/service-codes/service-codes.module';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module';
import { ProblemCategoriesModule } from './modules/problem-categories/problem-categories.module';
import { SourceTriggersModule } from './modules/source-triggers/source-triggers.module';
import { EmailTemplatesModule } from './modules/email-templates/email-templates.module';
import { ImportModule } from './modules/import/import.module';
import { ExportModule } from './modules/export/export.module';
import { AssessmentsModule } from './modules/assessments/assessments.module';
import { MobileAuthModule } from './modules/mobile-auth/mobile-auth.module';
import { BookingModule } from './modules/booking/booking.module';
import { ChatModule } from './modules/chat/chat.module';
import { SurveysModule } from './modules/surveys/surveys.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ContentModule } from './modules/content/content.module';
import { ProfileModule } from './modules/profile/profile.module';
import { AzureKeyVaultModule } from './integrations/azure-keyvault/azure-keyvault.module';
import { AzureBlobModule } from './integrations/azure-blob/azure-blob.module';
import { AzureEmailModule } from './integrations/azure-email/azure-email.module';
import { AzureSignalRModule } from './integrations/azure-signalr/azure-signalr.module';
import { AzureNotificationHubsModule } from './integrations/azure-notification-hubs/azure-notification-hubs.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSession } from './database/entities';
import { OutlookModule } from './integrations/outlook/outlook.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      cache: true,
      load: [appConfig, databaseConfig, redisConfig, azureConfig],
    }),

    // CLS (Continuation-Local Storage) — request-scoped context (IP, UA) for AuditService
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),

    // Rate limiting
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            ttl: configService.get<number>('app.throttleTtl') ?? 60000,
            limit: configService.get<number>('app.throttleLimit') ?? 100,
          },
        ],
      }),
    }),

    // Database
    DatabaseModule,
    TypeOrmModule.forFeature([UserSession]),

    // Redis + Queues
    RedisModule.forRoot(),
    QueueModule,

    // Feature modules
    HealthModule,
    AuditModule,
    UsersModule,
    AuthModule,
    AccountsModule,
    EmployeesModule,
    CasesModule,
    SessionsModule,
    HotlineModule,
    CriticalCasesModule,
    ProvidersModule,
    ReportsModule,
    OtpModule,
    RolesModule,
    SettingsModule,
    CategorySetsModule,
    ServiceCodesModule,
    ReferenceDataModule,
    ProblemCategoriesModule,
    SourceTriggersModule,
    EmailTemplatesModule,
    ImportModule,
    ExportModule,
    AssessmentsModule,

    // Mobile backend modules
    MobileAuthModule,
    BookingModule,
    ChatModule,
    SurveysModule,
    NotificationsModule,
    ContentModule,
    ProfileModule,

    // Azure integrations
    AzureKeyVaultModule,
    AzureBlobModule,
    AzureEmailModule,
    AzureSignalRModule,
    AzureNotificationHubsModule,
    OutlookModule,
  ],
  providers: [
    // Global exception filter — consistent error responses
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    // Global guards — secure by default, use @Public() to opt out
    // Guard order matters: JWT → Roles → Permissions → Throttle → SessionActivity
    { provide: APP_GUARD, useClass: JwtAuthGuard }, // 1. Authenticate
    { provide: APP_GUARD, useClass: RolesGuard }, // 2. Check @Roles() decorator
    { provide: APP_GUARD, useClass: PermissionGuard }, // 3. Check @RequirePermission()
    { provide: APP_GUARD, useClass: ThrottleBehindLoginGuard }, // 4. Rate limiting
    { provide: APP_GUARD, useClass: SessionActivityGuard }, // 5. Update session timestamp
    // Global interceptors — consistent response format and logging
    // RequestContextInterceptor is outermost so CLS is populated for every in-flight
    // request (including cache hits) before any other interceptor or handler runs.
    // PermissionsVersionInterceptor sits between RequestContext and AppCacheInterceptor
    // so it runs even on cache-hit responses: AppCacheInterceptor short-circuits by
    // returning of(cachedData) without calling next.handle() on inner interceptors,
    // meaning anything registered *after* it would never emit X-Permissions-Version
    // for cached responses.
    { provide: APP_INTERCEPTOR, useClass: RequestContextInterceptor },
    { provide: APP_INTERCEPTOR, useClass: PermissionsVersionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AppCacheInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
