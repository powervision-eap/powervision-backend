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
  Req,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes } from '@nestjs/swagger';
import { FastifyRequest, FastifyReply } from 'fastify';
import { AccountsService } from './accounts.service';

type FastifyRequestWithMultipart = FastifyRequest & {
  file?: () => Promise<{
    filename: string;
    mimetype: string;
    fields: Record<string, { value: string }>;
    toBuffer: () => Promise<Buffer>;
  }>;
};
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
import { Roles, CurrentUser, RequirePermission, NoCache } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'create')
  @ApiOperation({ summary: 'Create account (admin only)' })
  create(@Body() dto: CreateAccountDto, @CurrentUser('sub') actorId: string) {
    return this.accountsService.create(dto, actorId);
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
  @ApiOperation({ summary: 'Get all accounts' })
  findAll(@Query() query: ListAccountsQueryDto) {
    return this.accountsService.findAll(query);
  }

  @Get(':id/sub-accounts')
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
  @ApiOperation({ summary: 'Get sub-accounts for a parent account' })
  getSubAccounts(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getSubAccounts(id);
  }

  @Get(':id/hierarchy')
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
  @ApiOperation({ summary: 'Get account hierarchy (parent + siblings/children)' })
  getAccountHierarchy(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getAccountHierarchy(id);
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
  @ApiOperation({ summary: 'Get account by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.findById(id);
  }

  @Get(':id/contracts')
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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

  @Get(':id/contracts/:contractId')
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
  @RequirePermission('eap_contract', 'read')
  @ApiOperation({ summary: 'Get contract by ID' })
  getContractById(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
  ) {
    return this.accountsService.getContractById(accountId, contractId);
  }

  @Patch(':id/contracts/:contractId')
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
  @ApiOperation({ summary: 'Get all headcount history for account (all contracts)' })
  getHeadcountHistory(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getHeadcountHistory(id);
  }

  @Get(':id/contracts/:contractId/headcount-history')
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
  @RequirePermission('eap_contract', 'read')
  @ApiOperation({ summary: 'Get headcount history for a specific contract' })
  getContractHeadcountHistory(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
  ) {
    return this.accountsService.getHeadcountHistory(accountId, contractId);
  }

  @Get(':id/active-contract')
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
  @RequirePermission('eap_contract', 'read')
  @ApiOperation({ summary: 'Get active contract for account' })
  getActiveContract(@Param('id', ParseUuidPipe) id: string) {
    return this.accountsService.getActiveContract(id);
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
  @ApiOperation({ summary: 'Delete account (admin only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.accountsService.softDelete(id, actorId);
  }

  // --- POC Management ---

  @Get(':id/pocs')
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('account_management', 'create')
  @ApiOperation({
    summary: 'Create account POC',
    description:
      'Creates a new Point of Contact for the account. The `code` field is auto-generated in the format POC-<COMPANYCODE>-<SEQ> and should not be supplied in the request body.',
  })
  createPoc(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateAccountPocDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.createPoc(id, dto, actorId);
  }

  // --- Program Scope Management ---

  @Get(':id/contracts/:contractId/scopes')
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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

  @Post(':id/contracts/:contractId/headcount')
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
  @RequirePermission('eap_contract', 'update')
  @ApiOperation({ summary: 'Submit headcount update for a contract' })
  submitHeadcount(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('contractId', ParseUuidPipe) contractId: string,
    @Body() dto: SubmitHeadcountDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.submitHeadcount(accountId, contractId, dto, actorId);
  }

  @Patch(':id/contracts/:contractId/scopes/:scopeId')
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
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Accounting_Manager',
    'Accounting_Staff',
    'Regular_User_Admin',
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
  @ApiOperation({ summary: 'Update account brand color' })
  updateBrandColor(
    @Param('id', ParseUuidPipe) accountId: string,
    @Body() dto: UpdateBrandColorDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.updateBranding(accountId, 'brandColor', dto.brandColor, actorId);
  }

  // --- Document Management ---

  @Get(':id/documents')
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
  @ApiOperation({ summary: 'List documents for an account' })
  listDocuments(@Param('id', ParseUuidPipe) accountId: string) {
    return this.accountsService.listDocuments(accountId);
  }

  @Post(':id/documents')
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
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a document for an account' })
  async uploadDocument(
    @Param('id', ParseUuidPipe) accountId: string,
    @CurrentUser('sub') actorId: string,
    @Req() req: FastifyRequestWithMultipart,
  ) {
    const file = await req.file?.();
    if (!file) throw new BadRequestException('No file uploaded');

    const buffer = await file.toBuffer();
    // `label` is sent as a multipart field alongside the file
    const label = (file.fields?.['label']?.value ?? '').trim() || file.filename;

    return this.accountsService.uploadDocument(
      accountId,
      label,
      buffer,
      file.filename,
      file.mimetype,
      actorId,
    );
  }

  @Patch(':id/documents/:docId/label')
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
  @ApiOperation({ summary: 'Rename a document label' })
  updateDocumentLabel(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('docId', ParseUuidPipe) docId: string,
    @Body() body: { label: string },
    @CurrentUser('sub') actorId: string,
  ) {
    if (!body.label?.trim()) throw new BadRequestException('label is required');
    return this.accountsService.updateDocumentLabel(accountId, docId, body.label, actorId);
  }

  @Get(':id/documents/:docId/download')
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
  @ApiOperation({ summary: 'Download a document (forces save-as)' })
  async downloadDocument(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('docId', ParseUuidPipe) docId: string,
    @Res() res: FastifyReply,
  ) {
    const { buffer, doc } = await this.accountsService.downloadDocument(accountId, docId);
    const mimeType = doc.mimeType ?? 'application/octet-stream';
    const filename = encodeURIComponent(doc.originalFilename);

    void res
      .header('Content-Type', mimeType)
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .header('Content-Length', String(buffer.length))
      .send(buffer);
  }

  @Get(':id/documents/:docId/view')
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
  @ApiOperation({ summary: 'View a document inline in the browser' })
  async viewDocument(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('docId', ParseUuidPipe) docId: string,
    @Res() res: FastifyReply,
  ) {
    const { buffer, doc } = await this.accountsService.downloadDocument(accountId, docId);
    const mimeType = doc.mimeType ?? 'application/octet-stream';
    const filename = encodeURIComponent(doc.originalFilename);

    void res
      .header('Content-Type', mimeType)
      .header('Content-Disposition', `inline; filename="${filename}"`)
      .header('Content-Length', String(buffer.length))
      .send(buffer);
  }

  @Delete(':id/documents/:docId')
  @HttpCode(204)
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
  @ApiOperation({ summary: 'Delete a document' })
  deleteDocument(
    @Param('id', ParseUuidPipe) accountId: string,
    @Param('docId', ParseUuidPipe) docId: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.accountsService.deleteDocument(accountId, docId, actorId);
  }
}
