import { Controller, Get, Post, Param, Query, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { QueueReportExportDto } from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { CurrentUser } from '@/common/decorators/current-user.decorator';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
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
  @ApiOperation({ summary: 'Get dashboard summary (overall stats)' })
  async getDashboardSummary() {
    return this.reportsService.getDashboardSummary();
  }

  @Get('utilization')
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
  @RequirePermission('utilization_reports', 'read')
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
  @RequirePermission('utilization_reports', 'read')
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
  @ApiOperation({
    summary: 'Get all accounts listing with contracts, utilization, employee counts',
  })
  async getAccountsListing() {
    return this.reportsService.getAccountsListing();
  }

  @Get('account/:accountId')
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
  @ApiOperation({ summary: 'Get account report (cases, sessions, employees)' })
  async getAccountReport(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.reportsService.getAccountReport(accountId);
  }

  @Get('hr-dashboard/:accountId')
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
  @ApiOperation({ summary: 'Get HR POC read-only dashboard for a company' })
  async getHrDashboard(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.reportsService.getHrDashboard(accountId);
  }

  @Get('engagement')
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
  @ApiOperation({ summary: 'Queue a report export (PDF/CSV/XLSX)' })
  async queueExport(@Body() dto: QueueReportExportDto, @CurrentUser('sub') actorId: string) {
    return this.reportsService.queueExport(dto.type, dto.format, dto.filters || {}, actorId);
  }

  @Get('user-summary')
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
  @ApiOperation({ summary: 'Get user/employee summary report' })
  async getUserSummaryReport() {
    return this.reportsService.getUserSummaryReport();
  }

  @Get('account-summary')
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
  @ApiOperation({ summary: 'Get account summary report' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  async getAccountSummaryReport(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.reportsService.getAccountSummaryReport({ search, status });
  }
}
