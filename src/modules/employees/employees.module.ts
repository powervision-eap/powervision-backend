import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { EmployeesService } from './employees.service';
import { EmployeesController } from './employees.controller';
import { Employee, Dependent, Account } from '@/database/entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Employee, Dependent, Account]),
    AuditModule,
    BullModule.registerQueue({ name: 'email' }), // global config in redis.module.ts sets retry/backoff
  ],
  controllers: [EmployeesController],
  providers: [EmployeesService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
