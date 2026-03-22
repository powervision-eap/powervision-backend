import { Controller, Get, Post, Query, Res, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FastifyReply } from 'fastify';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { ExportService } from './export.service';
import { QueueExportDto } from './dto';

@ApiTags('Export')
@Controller('export')
@ApiBearerAuth()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  /**
   * Employee export — gated by employee_bulk_upload (not regular_reports) because
   * this endpoint is called from /dashboard/employees/export, which is route-gated
   * by employee_bulk_upload. Using regular_reports here would cause a latent 403
   * for any custom role that has employee_bulk_upload but not regular_reports.
   */
  @Get('employees')
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Export employees as CSV or XLSX' })
  @ApiQuery({ name: 'accountId', required: false, type: String })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['active', 'pending', 'inactive', 'separated'],
  })
  @ApiQuery({ name: 'format', required: false, enum: ['csv', 'xlsx'], example: 'csv' })
  async exportEmployees(
    @Query('accountId') accountId: string,
    @Query('status') status: string | undefined,
    @Query('format') format: string = 'csv',
    @Res() reply: FastifyReply,
  ) {
    const result = await this.exportService.exportEmployees(
      accountId,
      format as 'csv' | 'xlsx',
      status,
    );

    await reply
      .header('Content-Type', result.contentType)
      .header('Content-Disposition', `attachment; filename="${result.filename}"`)
      .send(result.buffer);
  }

  @Get('cases')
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
  @RequirePermission('regular_reports', 'read')
  @ApiOperation({ summary: 'Queue large export for background processing' })
  async queueExport(@Body() dto: QueueExportDto) {
    return this.exportService.queueExport(dto.type, dto.format, dto.filters || {});
  }
}
