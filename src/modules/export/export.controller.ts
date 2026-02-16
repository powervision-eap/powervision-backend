import { Controller, Get, Post, Query, Res, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FastifyReply } from 'fastify';
import { Roles } from '@/common/decorators';
import { ExportService } from './export.service';

@ApiTags('Export')
@Controller('export')
@ApiBearerAuth()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get('employees')
  @Roles('admin', 'super_admin', 'account_manager')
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
  @Roles('admin', 'super_admin', 'account_manager')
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
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Queue large export for background processing' })
  async queueExport(
    @Body() body: { type: string; format: string; filters?: Record<string, string> },
  ) {
    return this.exportService.queueExport(body.type, body.format, body.filters || {});
  }
}
