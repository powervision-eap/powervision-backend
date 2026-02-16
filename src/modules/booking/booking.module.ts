import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Session,
  Case,
  Provider,
  ProviderAvailability,
  Contract,
  DataPrivacyConsent,
  ProgramScope,
  Employee,
} from '@/database/entities';
import { BookingService } from './booking.service';
import { BookingController } from './booking.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Session,
      Case,
      Provider,
      ProviderAvailability,
      Contract,
      DataPrivacyConsent,
      ProgramScope,
      Employee,
    ]),
    AuditModule,
  ],
  controllers: [BookingController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
