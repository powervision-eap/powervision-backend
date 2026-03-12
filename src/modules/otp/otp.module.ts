import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Otp } from '@/database/entities';
import { OtpService } from './otp.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([Otp]), AuditModule],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
