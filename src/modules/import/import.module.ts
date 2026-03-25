import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportJob, Account } from '@/database/entities';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';
import { AuditModule } from '../audit/audit.module';
import { AzureBlobModule } from '@/integrations/azure-blob/azure-blob.module';

@Module({
  imports: [TypeOrmModule.forFeature([ImportJob, Account]), AuditModule, AzureBlobModule],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [ImportService],
})
export class ImportModule {}
