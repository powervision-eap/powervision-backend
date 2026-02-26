import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AccountsService } from './accounts.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  CreateAccountPocDto,
  CreateProgramScopeDto,
  CreateContractDto,
  UpdateContractDto,
} from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { PaginationDto } from '@/common/dto';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Accounts')
@ApiBearerAuth()
@Controller('accounts')
@UseGuards(PermissionGuard)
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'create')
  @ApiOperation({ summary: 'Create account (admin only)' })
  create(@Body() dto: CreateAccountDto, @CurrentUser('sub') actorId: string) {
    return this.accountsService.create(dto, actorId);
  }

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get all accounts' })
  findAll(@Query() pagination: PaginationDto) {
    return this.accountsService.findAll(pagination.page, pagination.limit);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get account by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.findById(id);
  }

  @Get(':id/contracts')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('eap_contract', 'read')
  @ApiOperation({ summary: 'Get account contracts' })
  getContracts(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getContracts(id);
  }

  @Post(':id/contracts')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'create')
  @ApiOperation({ summary: 'Create contract for account' })
  createContract(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateContractDto,
    @CurrentUser('sub') actorId: string,
  ) {
    // Ensure accountId in DTO matches the URL parameter
    dto.accountId = id;
    return this.accountsService.createContract(dto, actorId);
  }

  @Patch(':id/contracts/:contractId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'update')
  @ApiOperation({ summary: 'Update contract' })
  updateContract(
    @Param('id', ParseUuidPipe) _accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Body() dto: UpdateContractDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateContract(contractId, dto, actorId);
  }

  @Get(':id/headcount-history')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get account headcount history' })
  getHeadcountHistory(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getHeadcountHistory(id);
  }

  @Patch(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Update account (admin only)' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateAccountDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('account_management', 'delete')
  @ApiOperation({ summary: 'Delete account (admin only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.accountsService.softDelete(id, actorId);
  }

  // --- POC Management ---

  @Get(':id/pocs')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('account_management', 'read')
  @ApiOperation({ summary: 'Get account POCs' })
  getPocs(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getPocs(id);
  }

  @Post(':id/pocs')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'create')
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('eap_contract', 'read')
  @ApiOperation({ summary: 'Get contract program scopes' })
  getScopes(
    @Param('id', ParseUuidPipe) id: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
  ) {
    return this.accountsService.getScopes(id, contractId);
  }

  @Post(':id/contracts/:contractId/scopes')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'create')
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
