import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ImportJob } from '@/database/entities';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

@Module({
  imports: [TypeOrmModule.forFeature([ImportJob]), BullModule.registerQueue({ name: 'import' })],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [ImportService],
})
export class ImportModule {}
