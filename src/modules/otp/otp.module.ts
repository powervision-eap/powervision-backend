import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { Otp } from '@/database/entities';
import { OtpService } from './otp.service';

@Module({
  imports: [TypeOrmModule.forFeature([Otp]), BullModule.registerQueue({ name: 'email' })],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
