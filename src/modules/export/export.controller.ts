import { Controller, Get, Post, Query, Res, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FastifyReply } from 'fastify';
import { Roles } from '@/common/decorators';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { ExportService } from './export.service';
import { QueueExportDto } from './dto';

@ApiTags('Export')
@Controller('export')
@ApiBearerAuth()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get('employees')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'EAPCounseling_Manager',
    'EAPIntakeSupport_Manager',
    'TrainingServices_Manager',
    'Regular_User_Admin',
  )
  @RequirePermission('regular_reports', 'read')
  @ApiOperation({ summary: 'Export employees as CSV or XLSX' })
  @ApiQuery({ name: 'accountId', required: true, type: String })
  @ApiQuery({ name: 'format', required: false, enum: ['csv', 'xlsx'], example: 'csv' })
  async exportEmployees(
    @Query('accountId') accountId: string,
    @Query('format') format: string = 'csv',
    @Res() reply: FastifyReply,
  ) {
    const result = await this.exportService.exportEmployees(accountId, format as 'csv' | 'xlsx');

    await reply
      .header('Content-Type', result.contentType)
      .header('Content-Disposition', `attachment; filename="${result.filename}"`)
      .send(result.buffer);
  }

  @Get('cases')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'EAPCounseling_Manager',
    'EAPIntakeSupport_Manager',
    'TrainingServices_Manager',
    'Regular_User_Admin',
  )
  @RequirePermission('regular_reports', 'read')
  @ApiOperation({ summary: 'Export cases as CSV or XLSX' })
  @ApiQuery({ name: 'accountId', required: false, type: String })
  @ApiQuery({ name: 'format', required: false, enum: ['csv', 'xlsx'], example: 'csv' })
  async exportCases(
    @Query('accountId') accountId: string,
    @Query('format') format: string = 'csv',
    @Res() reply: FastifyReply,
  ) {
    const result = await this.exportService.exportCases(accountId, format as 'csv' | 'xlsx');

    await reply
      .header('Content-Type', result.contentType)
      .header('Content-Disposition', `attachment; filename="${result.filename}"`)
      .send(result.buffer);
  }

  @Post('queue')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'EAPCounseling_Manager',
    'EAPIntakeSupport_Manager',
    'TrainingServices_Manager',
    'Regular_User_Admin',
  )
  @RequirePermission('regular_reports', 'read')
  @ApiOperation({ summary: 'Queue large export for background processing' })
  async queueExport(@Body() dto: QueueExportDto) {
    return this.exportService.queueExport(dto.type, dto.format, dto.filters || {});
  }
}
