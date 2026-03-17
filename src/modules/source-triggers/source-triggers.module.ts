import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SourceTrigger, SourceTriggerSubcategory } from '@/database/entities';
import { SourceTriggersController } from './source-triggers.controller';
import { SourceTriggersService } from './source-triggers.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([SourceTrigger, SourceTriggerSubcategory]), AuditModule],
  controllers: [SourceTriggersController],
  providers: [SourceTriggersService],
  exports: [SourceTriggersService],
})
export class SourceTriggersModule {}
