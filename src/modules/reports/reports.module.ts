import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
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
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
