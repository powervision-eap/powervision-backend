import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeCountsByStatusDto } from './dto';
import { RequirePermission, NoCache } from '@/common/decorators';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { Employee } from '@/database/entities';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  @RequirePermission('employee_bulk_upload', 'create')
  @ApiOperation({ summary: 'Create new employee' })
  async create(@Body() dto: CreateEmployeeDto, @CurrentUser('sub') actorId: string) {
    return this.employeesService.create(dto, actorId);
  }

  @Get()
  @NoCache()
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Get all employees (paginated)' })
  @ApiPaginated(Employee)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Employee>> {
    return this.employeesService.findAll(page, limit);
  }

  @Get('pending')
  @NoCache()
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Get pending employees (paginated)' })
  @ApiPaginated(Employee)
  async findPending(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Employee>> {
    return this.employeesService.findPending(page, limit);
  }

  /**
   * Account-scoped employee list — used by the Account detail page.
   * Guards with account_management (not employee_bulk_upload) so roles that
   * manage accounts (e.g. Accounting_Manager) can view employees under an
   * account without needing access to the standalone Employees page.
   */
  @Get('account/:accountId')
  @NoCache()
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get employees by account (paginated)' })
  @ApiPaginated(Employee)
  async findByAccount(
    @Param('accountId', ParseUuidPipe) accountId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Employee>> {
    return this.employeesService.findByAccountId(accountId, page, limit);
  }

  /** Account-scoped counts — same rationale as findByAccount above. */
  @Get('account/:accountId/counts')
  @NoCache()
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get employee status counts for an account' })
  @ApiResponse({ status: 200, type: EmployeeCountsByStatusDto })
  async getCountsByAccount(
    @Param('accountId', ParseUuidPipe) accountId: string,
  ): Promise<EmployeeCountsByStatusDto> {
    return this.employeesService.getCountsByAccount(accountId);
  }

  @Get(':id')
  @NoCache()
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Get employee by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.employeesService.findById(id);
  }

  @Patch(':id')
  @RequirePermission('employee_bulk_upload', 'update')
  @ApiOperation({ summary: 'Update employee' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.employeesService.update(id, dto, actorId);
  }

  @Patch(':id/approve')
  @RequirePermission('employee_bulk_upload', 'update')
  @ApiOperation({ summary: 'Approve pending employee' })
  async approve(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.employeesService.approve(id, actorId);
  }

  @Delete(':id')
  @RequirePermission('employee_bulk_upload', 'delete')
  @ApiOperation({ summary: 'Soft delete employee' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.employeesService.softDelete(id, actorId);
    return { message: 'Employee deleted successfully' };
  }

  @Post(':id/send-credentials')
  @RequirePermission('employee_bulk_upload', 'update')
  @ApiOperation({ summary: 'Queue welcome/credential email for employee' })
  async sendCredentials(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.employeesService.triggerCredentialEmail(id, actorId);
  }
}
