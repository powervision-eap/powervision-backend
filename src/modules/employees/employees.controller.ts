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
import { Roles, RequirePermission, NoCache } from '@/common/decorators';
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'create')
  @ApiOperation({ summary: 'Create new employee' })
  async create(@Body() dto: CreateEmployeeDto, @CurrentUser('sub') actorId: string) {
    return this.employeesService.create(dto, actorId);
  }

  @Get()
  @NoCache()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'read')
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get pending employees (paginated)' })
  @ApiPaginated(Employee)
  async findPending(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Employee>> {
    return this.employeesService.findPending(page, limit);
  }

  @Get('account/:accountId')
  @NoCache()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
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

  @Get('account/:accountId/counts')
  @NoCache()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get employee by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.employeesService.findById(id);
  }

  @Patch(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Update employee' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.employeesService.update(id, dto, actorId);
  }

  @Patch(':id/approve')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Approve pending employee' })
  async approve(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.employeesService.approve(id, actorId);
  }

  @Delete(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'delete')
  @ApiOperation({ summary: 'Soft delete employee' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.employeesService.softDelete(id, actorId);
    return { message: 'Employee deleted successfully' };
  }
}
