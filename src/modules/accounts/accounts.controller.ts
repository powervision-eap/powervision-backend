import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AccountsService } from './accounts.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  CreateAccountPocDto,
  CreateProgramScopeDto,
} from './dto';
import { Roles, CurrentUser } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { PaginationDto } from '@/common/dto';

@ApiTags('Accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Create account (admin only)' })
  create(@Body() dto: CreateAccountDto, @CurrentUser('sub') actorId: string) {
    return this.accountsService.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get all accounts' })
  findAll(@Query() pagination: PaginationDto) {
    return this.accountsService.findAll(pagination.page, pagination.limit);
  }

  @Get(':id')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get account by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.findById(id);
  }

  @Get(':id/contracts')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get account contracts' })
  getContracts(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getContracts(id);
  }

  @Get(':id/headcount-history')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get account headcount history' })
  getHeadcountHistory(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getHeadcountHistory(id);
  }

  @Patch(':id')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Update account (admin only)' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateAccountDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Delete account (admin only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.accountsService.softDelete(id, actorId);
  }

  // --- POC Management ---

  @Get(':id/pocs')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get account POCs' })
  getPocs(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getPocs(id);
  }

  @Post(':id/pocs')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Create account POC' })
  createPoc(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateAccountPocDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.createPoc(id, dto, actorId);
  }

  // --- Program Scope Management ---

  @Get(':id/contracts/:contractId/scopes')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get contract program scopes' })
  getScopes(
    @Param('id', ParseUuidPipe) id: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
  ) {
    return this.accountsService.getScopes(id, contractId);
  }

  @Post(':id/contracts/:contractId/scopes')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Create contract program scope' })
  createScope(
    @Param('id', ParseUuidPipe) id: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Body() dto: CreateProgramScopeDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.createScope(id, contractId, dto, actorId);
  }
}
