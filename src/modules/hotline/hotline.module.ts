import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HotlineService } from './hotline.service';
import { HotlineController } from './hotline.controller';
import { HotlineLog, Employee, Case, Session, Provider } from '@/database/entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([HotlineLog, Employee, Case, Session, Provider]), AuditModule],
  controllers: [HotlineController],
  providers: [HotlineService],
  exports: [HotlineService],
})
export class HotlineModule {}
