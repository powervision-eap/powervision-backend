import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog, User } from '@/database/entities';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

/**
 * Audit Module - Audit logging for SOC 2 compliance
 * Single Responsibility: Audit logging only
 *
 * Exported globally so all modules can inject AuditService
 */
@Module({
  imports: [TypeOrmModule.forFeature([AuditLog, User])],
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
