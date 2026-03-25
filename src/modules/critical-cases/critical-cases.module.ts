import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { CriticalCasesService } from './critical-cases.service';
import { CriticalCasesController } from './critical-cases.controller';
import { CriticalCase, RiskFactor, SafetyPlan, User } from '@/database/entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CriticalCase, RiskFactor, SafetyPlan, User]),
    AuditModule,
    BullModule.registerQueue({ name: 'email' }),
  ],
  controllers: [CriticalCasesController],
  providers: [CriticalCasesService],
  exports: [CriticalCasesService],
})
export class CriticalCasesModule {}
