import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { Employee, Case } from '@/database/entities';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';

@Module({
  imports: [
    TypeOrmModule.forFeature([Employee, Case]),
    BullModule.registerQueue({ name: 'report' }),
  ],
  controllers: [ExportController],
  providers: [ExportService, CsvReportGenerator, ExcelReportGenerator],
  exports: [ExportService],
})
export class ExportModule {}
