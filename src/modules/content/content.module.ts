import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Faq, Account, Contract, ProgramScope } from '@/database/entities';
import { ContentService } from './content.service';
import { ContentController } from './content.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([Faq, Account, Contract, ProgramScope]), AuditModule],
  controllers: [ContentController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
