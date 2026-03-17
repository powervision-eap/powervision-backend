import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Account,
  Contract,
  HeadcountHistory,
  AccountPoc,
  ProgramScope,
  AccountDocument,
} from '@/database/entities';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AuditModule } from '../audit/audit.module';
import { AzureBlobModule } from '@/integrations/azure-blob/azure-blob.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      Contract,
      HeadcountHistory,
      AccountPoc,
      ProgramScope,
      AccountDocument,
    ]),
    AuditModule,
    AzureBlobModule,
  ],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
