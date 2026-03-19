import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Account,
  Contract,
  HeadcountHistory,
  AccountPoc,
  ProgramScope,
  AccountDocument,
  Role,
} from '@/database/entities';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AuditModule } from '../audit/audit.module';
import { AzureBlobModule } from '@/integrations/azure-blob/azure-blob.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      Contract,
      HeadcountHistory,
      AccountPoc,
      ProgramScope,
      AccountDocument,
      Role,
    ]),
    AuditModule,
    AzureBlobModule,
    UsersModule,
  ],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
