import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PasswordResetToken, UserSession, PasswordHistory } from '@/database/entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { LocalStrategy } from './strategies/local.strategy';
import { EntraIdStrategy } from './strategies/entra-id.strategy';
import { UsersModule } from '../users/users.module';
import { EmployeesModule } from '../employees/employees.module';
import { OtpModule } from '../otp/otp.module';
import { AuditModule } from '../audit/audit.module';
import { AzureEmailModule } from '@/integrations/azure-email/azure-email.module';
import { AzureBlobModule } from '@/integrations/azure-blob/azure-blob.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([PasswordResetToken, UserSession, PasswordHistory]),
    UsersModule,
    EmployeesModule,
    OtpModule,
    AuditModule,
    AzureEmailModule,
    AzureBlobModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get('app.jwtSecret'),
        signOptions: {
          expiresIn: configService.get('app.jwtAccessExpiry'),
          algorithm: 'HS256' as const,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, LocalStrategy, EntraIdStrategy],
  exports: [AuthService],
})
export class AuthModule {}
