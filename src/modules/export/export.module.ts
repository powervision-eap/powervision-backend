import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee, Case } from '@/database/entities';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';

@Module({
  imports: [
    TypeOrmModule.forFeature([Employee, Case]),
  ],
  controllers: [ExportController],
  providers: [ExportService, CsvReportGenerator, ExcelReportGenerator],
  exports: [ExportService],
})
export class ExportModule {}
