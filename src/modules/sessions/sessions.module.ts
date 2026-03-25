import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { SessionsService } from './sessions.service';
import { SessionsController } from './sessions.controller';
import { SchedulingConflictService } from './scheduling-conflict.service';
import { Session, Contract, Provider } from '@/database/entities';
import { AuditModule } from '../audit/audit.module';
import { OutlookModule } from '@/integrations/outlook/outlook.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Session, Contract, Provider]),
    AuditModule,
    BullModule.registerQueue({ name: 'notification' }),
    BullModule.registerQueue({ name: 'email' }),
    OutlookModule,
  ],
  controllers: [SessionsController],
  providers: [SessionsService, SchedulingConflictService],
  exports: [SessionsService, SchedulingConflictService],
})
export class SessionsModule {}
