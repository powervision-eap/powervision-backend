import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';
import {
  Case,
  Session,
  Contract,
  Account,
  Employee,
  HotlineLog,
  CriticalCase,
} from '@/database/entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Case,
      Session,
      Contract,
      Account,
      Employee,
      HotlineLog,
      CriticalCase,
    ]),
    BullModule.registerQueue({ name: 'report' }),
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
