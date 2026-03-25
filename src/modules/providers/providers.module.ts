import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProvidersService } from './providers.service';
import { ProvidersController } from './providers.controller';
import {
  Provider,
  ProviderAvailability,
  ServiceAssignment,
  Session,
  User,
} from '@/database/entities';
import { AuditModule } from '../audit/audit.module';
import { OutlookModule } from '@/integrations/outlook/outlook.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Provider, ProviderAvailability, ServiceAssignment, Session, User]),
    AuditModule,
    OutlookModule,
  ],
  controllers: [ProvidersController],
  providers: [ProvidersService],
  exports: [ProvidersService],
})
export class ProvidersModule {}
