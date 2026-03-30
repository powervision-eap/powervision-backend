import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { User, Role, UserSession } from '@/database/entities';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { AuditModule } from '../audit/audit.module';

import { OutlookModule } from '@/integrations/outlook/outlook.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role, UserSession]),
    AuditModule,
    OutlookModule,
    BullModule.registerQueue({ name: 'email' }),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
