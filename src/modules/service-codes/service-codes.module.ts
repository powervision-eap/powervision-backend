import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServiceCode } from '@/database/entities';
import { ServiceCodesController } from './service-codes.controller';
import { ServiceCodesService } from './service-codes.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([ServiceCode]), AuditModule],
  controllers: [ServiceCodesController],
  providers: [ServiceCodesService],
  exports: [ServiceCodesService],
})
export class ServiceCodesModule {}
