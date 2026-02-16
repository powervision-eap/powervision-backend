import { Controller, Get, Post, Param, Query, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get dashboard summary (overall stats)' })
  async getDashboardSummary() {
    return this.reportsService.getDashboardSummary();
  }

  @Get('utilization')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get utilization report (sessions completed vs contract limits)' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getUtilizationReport(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    return this.reportsService.getUtilizationReport(start, end);
  }

  @Get('utilization/detailed')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get detailed utilization report with demographics and trends' })
  @ApiQuery({ name: 'accountId', required: true, type: String })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getDetailedUtilizationReport(
    @Query('accountId') accountId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.reportsService.getDetailedUtilizationReport(
      accountId,
      new Date(startDate),
      new Date(endDate),
    );
  }

  @Get('accounts/listing')
  @Roles('admin', 'manager')
  @ApiOperation({
    summary: 'Get all accounts listing with contracts, utilization, employee counts',
  })
  async getAccountsListing() {
    return this.reportsService.getAccountsListing();
  }

  @Get('account/:accountId')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get account report (cases, sessions, employees)' })
  async getAccountReport(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.reportsService.getAccountReport(accountId);
  }

  @Get('hr-dashboard/:accountId')
  @Roles('admin', 'manager', 'hr_poc')
  @ApiOperation({ summary: 'Get HR POC read-only dashboard for a company' })
  async getHrDashboard(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.reportsService.getHrDashboard(accountId);
  }

  @Get('engagement')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get engagement report (cases, sessions, cancellation/no-show rates)' })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getEngagementReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.reportsService.getEngagementReport(new Date(startDate), new Date(endDate));
  }

  @Post('export')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Queue a report export (PDF/CSV/XLSX)' })
  async queueExport(
    @Body() body: { type: string; format: string; filters?: Record<string, string> },
  ) {
    return this.reportsService.queueExport(body.type, body.format, body.filters || {});
  }
}
