import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User, Role } from '@/database/entities';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { AuditModule } from '../audit/audit.module';
import { AzureEmailModule } from '@/integrations/azure-email/azure-email.module';
import { OutlookModule } from '@/integrations/outlook/outlook.module';

@Module({
  imports: [TypeOrmModule.forFeature([User, Role]), AuditModule, AzureEmailModule, OutlookModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
