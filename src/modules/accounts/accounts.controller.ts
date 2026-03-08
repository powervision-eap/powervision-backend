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
  HttpCode,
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
  UpdateContractStatusDto,
  UpdateAccountPocDto,
  SubmitHeadcountDto,
  UpdateProgramScopeDto,
  UpdateBrandColorDto,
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
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Body() dto: UpdateContractDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateContract(accountId, contractId, dto, actorId);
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
  @HttpCode(204)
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

  @Patch(':id/contracts/:contractId/status')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'update')
  @ApiOperation({ summary: 'Update contract status (workflow)' })
  updateContractStatus(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Body() dto: UpdateContractStatusDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateContractStatus(accountId, contractId, dto.status, actorId);
  }

  @Patch(':id/pocs/:pocId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Update account POC' })
  updatePoc(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('pocId', ParseUuidPipe) pocId: string,
    @Body() dto: UpdateAccountPocDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updatePoc(accountId, pocId, dto, actorId);
  }

  @Delete(':id/pocs/:pocId')
  @HttpCode(204)
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'delete')
  @ApiOperation({ summary: 'Delete account POC' })
  deletePoc(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('pocId', ParseUuidPipe) pocId: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.deletePoc(accountId, pocId, actorId);
  }

  @Post(':id/headcount')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Submit monthly headcount' })
  submitHeadcount(
    @Param('id', ParseUuidPipe) accountId: string,
    @Body() dto: SubmitHeadcountDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.submitHeadcount(accountId, dto, actorId);
  }

  @Patch(':id/contracts/:contractId/scopes/:scopeId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'update')
  @ApiOperation({ summary: 'Update program scope' })
  updateScope(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Param('scopeId', ParseUuidPipe) scopeId: string,
    @Body() dto: UpdateProgramScopeDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateScope(accountId, contractId, scopeId, dto, actorId);
  }

  @Delete(':id/contracts/:contractId/scopes/:scopeId')
  @HttpCode(204)
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
  )
  @RequirePermission('eap_contract', 'delete')
  @ApiOperation({ summary: 'Delete program scope' })
  deleteScope(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Param('scopeId', ParseUuidPipe) scopeId: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.deleteScope(accountId, contractId, scopeId, actorId);
  }

  @Patch(':id/branding/color')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('account_management', 'update')
  @ApiOperation({ summary: 'Update account brand color' })
  updateBrandColor(
    @Param('id', ParseUuidPipe) accountId: string,
    @Body() dto: UpdateBrandColorDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateBranding(accountId, 'brandColor', dto.brandColor, actorId);
  }
}
