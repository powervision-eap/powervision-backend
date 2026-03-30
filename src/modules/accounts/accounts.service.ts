import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, ILike, Not, FindOptionsWhere } from 'typeorm';
import {
  Account,
  Contract,
  HeadcountHistory,
  AccountPoc,
  ProgramScope,
  AccountDocument,
  Role,
} from '@/database/entities';
import { UsersService } from '../users/users.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  CreateAccountPocDto,
  CreateProgramScopeDto,
  CreateContractDto,
  UpdateContractDto,
  UpdateAccountPocDto,
  UpdateProgramScopeDto,
  SubmitHeadcountDto,
} from './dto';
import { AuditService } from '../audit/audit.service';
import { ACCOUNT_POC_ROLE_NAME } from '@/common/constants/system.constants';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { PaginatedResponseDto } from '@/common/dto';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import * as path from 'path';
import { randomUUID } from 'crypto';

@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(HeadcountHistory)
    private readonly headcountHistoryRepository: Repository<HeadcountHistory>,
    @InjectRepository(AccountPoc)
    private readonly pocRepository: Repository<AccountPoc>,
    @InjectRepository(ProgramScope)
    private readonly programScopeRepository: Repository<ProgramScope>,
    @InjectRepository(AccountDocument)
    private readonly documentRepository: Repository<AccountDocument>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly auditService: AuditService,
    private readonly azureBlobService: AzureBlobService,
    private readonly usersService: UsersService,
  ) {}

  // --- Document Management ---

  private static readonly BLOB_CONTAINER = 'documents';
  /** 25 MB upload cap */
  private static readonly MAX_DOC_SIZE = 25 * 1024 * 1024;
  private static readonly ALLOWED_MIME_TYPES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'text/plain',
    'text/csv',
  ];

  async listDocuments(accountId: string): Promise<AccountDocument[]> {
    await this.findById(accountId); // validates account exists
    return this.documentRepository.find({
      where: { accountId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async uploadDocument(
    accountId: string,
    label: string,
    fileBuffer: Buffer,
    originalFilename: string,
    mimeType: string,
    actorId: string,
  ): Promise<AccountDocument> {
    await this.findById(accountId);

    if (!AccountsService.ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new BadRequestException(`File type "${mimeType}" is not allowed.`);
    }
    if (fileBuffer.length > AccountsService.MAX_DOC_SIZE) {
      throw new BadRequestException('File exceeds the 25 MB limit.');
    }

    const ext = path.extname(originalFilename).toLowerCase() || '';
    const blobName = `${accountId}/${randomUUID()}${ext}`;

    await this.azureBlobService.uploadFile(
      blobName,
      fileBuffer,
      AccountsService.BLOB_CONTAINER,
      mimeType,
    );

    const doc = this.documentRepository.create({
      accountId,
      label: label.trim(),
      originalFilename,
      storagePath: blobName,
      mimeType,
      fileSize: fileBuffer.length,
      createdBy: actorId,
    });
    const saved = await this.documentRepository.save(doc);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'account_document',
      entityId: saved.id,
      actorId,
      newValue: { accountId, label, originalFilename, blobName },
    });

    return saved;
  }

  async downloadDocument(
    accountId: string,
    docId: string,
  ): Promise<{ buffer: Buffer; doc: AccountDocument }> {
    await this.findById(accountId);
    const doc = await this.documentRepository.findOne({
      where: { id: docId, accountId, deletedAt: IsNull() },
    });
    if (!doc) throw new NotFoundException(`Document ${docId} not found`);

    const buffer = await this.azureBlobService.downloadFile(
      doc.storagePath,
      AccountsService.BLOB_CONTAINER,
    );
    if (!buffer) throw new NotFoundException('File not found in storage');

    return { buffer, doc };
  }

  async updateDocumentLabel(
    accountId: string,
    docId: string,
    label: string,
    actorId: string,
  ): Promise<AccountDocument> {
    await this.findById(accountId);
    const doc = await this.documentRepository.findOne({
      where: { id: docId, accountId, deletedAt: IsNull() },
    });
    if (!doc) throw new NotFoundException(`Document ${docId} not found`);

    const oldLabel = doc.label;
    doc.label = label.trim();
    doc.updatedBy = actorId;
    const updated = await this.documentRepository.save(doc);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account_document',
      entityId: docId,
      actorId,
      oldValue: { label: oldLabel },
      newValue: { label: updated.label },
    });

    return updated;
  }

  async deleteDocument(accountId: string, docId: string, actorId: string): Promise<void> {
    await this.findById(accountId);
    const doc = await this.documentRepository.findOne({
      where: { id: docId, accountId, deletedAt: IsNull() },
    });
    if (!doc) throw new NotFoundException(`Document ${docId} not found`);

    // Delete from blob storage (best-effort — don't fail if already gone)
    try {
      await this.azureBlobService.deleteFile(doc.storagePath, AccountsService.BLOB_CONTAINER);
    } catch {
      // Blob may already be deleted — safe to continue
    }

    await this.documentRepository.softDelete(docId);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'account_document',
      entityId: docId,
      actorId,
      oldValue: { accountId, label: doc.label, originalFilename: doc.originalFilename },
    });
  }

  async getSubAccounts(parentId: string): Promise<Account[]> {
    await this.findById(parentId); // validates parent exists
    return this.accountRepository.find({
      where: { parentAccountId: parentId, deletedAt: IsNull() },
      order: { name: 'ASC' },
    });
  }

  async getAccountHierarchy(accountId: string): Promise<{
    account: Account;
    parentAccount: Account | null;
    subAccounts: Account[];
  }> {
    const account = await this.findById(accountId);
    let parentAccount: Account | null = null;
    let subAccounts: Account[] = [];

    if (account.parentAccountId) {
      // This is a sub-account — fetch the parent and all its children (siblings + self)
      parentAccount = await this.findById(account.parentAccountId);
      subAccounts = await this.accountRepository.find({
        where: { parentAccountId: account.parentAccountId, deletedAt: IsNull() },
        order: { name: 'ASC' },
      });
    } else {
      // This is a parent account — fetch its children
      subAccounts = await this.accountRepository.find({
        where: { parentAccountId: accountId, deletedAt: IsNull() },
        order: { name: 'ASC' },
      });
    }

    return { account, parentAccount, subAccounts };
  }

  /**
   * Check if a company code is already taken (exact case-insensitive match).
   * Returns { available: true } if the code is free, or
   * { available: false, existingAccountName: string } if taken.
   */
  async checkCompanyCode(
    code: string,
    excludeAccountId?: string,
  ): Promise<{ available: boolean; existingAccountName?: string }> {
    const where: FindOptionsWhere<Account> = {
      companyCode: ILike(code),
      deletedAt: IsNull(),
    };
    if (excludeAccountId) {
      where.id = Not(excludeAccountId);
    }

    const existing = await this.accountRepository.findOne({ where, select: ['id', 'name'] });

    if (existing) {
      return { available: false, existingAccountName: existing.name };
    }
    return { available: true };
  }

  async create(dto: CreateAccountDto, actorId: string): Promise<Account> {
    if (dto.parentAccountId) {
      await this.validateParentAccount(dto.parentAccountId);
    }

    // Application-level uniqueness check (friendly error before DB constraint fires)
    if (dto.companyCode) {
      const { available } = await this.checkCompanyCode(dto.companyCode);
      if (!available) {
        throw new ConflictException(
          `Company code "${dto.companyCode}" is already in use. Please choose a different code.`,
        );
      }
    }

    const account = this.accountRepository.create({
      ...dto,
      createdBy: actorId,
    });

    try {
      const saved = await this.accountRepository.save(account);

      await this.auditService.log({
        action: 'CREATE',
        entityType: 'account',
        entityId: saved.id,
        actorId,
        newValue: saved,
      });

      return saved;
    } catch (err) {
      // Catch DB unique constraint violation (race condition fallback)
      if ((err as { code?: string }).code === '23505') {
        throw new ConflictException(
          `Company code "${dto.companyCode}" is already in use. Please choose a different code.`,
        );
      }
      throw err;
    }
  }

  async findAll(
    query: ListAccountsQueryDto = new ListAccountsQueryDto(),
    userAccountId?: string,
  ): Promise<PaginatedResponseDto<Account>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    // Build base filter — always exclude soft-deleted rows
    const base: FindOptionsWhere<Account> = { deletedAt: IsNull() };

    // Account scoping: POC/employee users only see their own company
    if (userAccountId) {
      base.id = userAccountId;
    }

    // topLevelOnly: restrict to root accounts (no parent)
    if (query.topLevelOnly === true) {
      base.parentAccountId = IsNull();
    }

    // excludeId: exclude a specific account (e.g. prevent self-as-parent)
    if (query.excludeId) {
      base.id = Not(query.excludeId);
    }

    // search: OR across name and companyCode (case-insensitive, parameterized)
    let where: FindOptionsWhere<Account> | FindOptionsWhere<Account>[];
    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      where = [
        { ...base, name: ILike(pattern) },
        { ...base, companyCode: ILike(pattern) },
      ];
    } else {
      where = base;
    }

    const [data, total] = await this.accountRepository.findAndCount({
      where,
      skip: query.skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<Account> {
    const account = await this.accountRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!account) {
      throw new NotFoundException(`Account ${id} not found`);
    }

    return account;
  }

  async update(id: string, dto: UpdateAccountDto, actorId: string): Promise<Account> {
    const account = await this.findById(id);

    if (
      dto.companyCode !== undefined &&
      account.companyCode !== null &&
      dto.companyCode !== account.companyCode
    ) {
      throw new BadRequestException('Account code (companyCode) cannot be changed after creation');
    }

    if (dto.parentAccountId !== undefined) {
      if (dto.parentAccountId) {
        await this.validateParentAccount(dto.parentAccountId, id);
        // Prevent assigning a parent that would make this account's children orphaned sub-sub-accounts
        const existingChildren = await this.accountRepository.count({
          where: { parentAccountId: id, deletedAt: IsNull() },
        });
        if (existingChildren > 0) {
          throw new BadRequestException(
            'Cannot make this account a sub-account because it already has sub-accounts. Remove its sub-accounts first.',
          );
        }
      }
    }

    const oldValue = { ...account };
    Object.assign(account, dto, { updatedBy: actorId });

    // Atomic: the account row and all cascade POC rows must commit or roll back together.
    // If any POC save fails mid-loop without a transaction the account would be persisted as
    // inactive while some POCs remain active — an inconsistent split state.
    // Audit logs are best-effort and intentionally written outside the transaction (project pattern).
    const { updated, pocAuditPairs } = await this.accountRepository.manager.transaction(
      async (manager) => {
        const saved = await manager.save(Account, account);

        const pairs: Array<{ old: AccountPoc; new: AccountPoc }> = [];

        // G4-A: Cascade deactivation to POCs when account is deactivated
        if (dto.isActive === false && oldValue.isActive === true) {
          const activePocs = await manager.find(AccountPoc, {
            where: { accountId: id, isActive: true, deletedAt: IsNull() },
          });

          for (const poc of activePocs) {
            const pocOldValue = { ...poc };
            poc.isActive = false;
            poc.updatedBy = actorId;
            const savedPoc = await manager.save(AccountPoc, poc);
            pairs.push({ old: pocOldValue, new: savedPoc });
          }
        }

        return { updated: saved, pocAuditPairs: pairs };
      },
    );

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    for (const { old, new: savedPoc } of pocAuditPairs) {
      await this.auditService.log({
        action: 'UPDATE',
        entityType: 'account_poc',
        entityId: savedPoc.id,
        actorId,
        oldValue: old,
        newValue: savedPoc,
      });
    }

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const account = await this.findById(id);

    // Guard: prevent deletion of parent accounts that still have active sub-accounts.
    // The FK uses onDelete: SET NULL, which would silently orphan children — block instead.
    const subAccountCount = await this.accountRepository.count({
      where: { parentAccountId: id, deletedAt: IsNull() },
    });
    if (subAccountCount > 0) {
      throw new BadRequestException(
        `Cannot delete this account because it has ${subAccountCount} active sub-account(s). Remove or reassign them first.`,
      );
    }

    await this.accountRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'account',
      entityId: id,
      actorId,
      oldValue: account,
    });
  }

  async getContracts(accountId: string): Promise<Contract[]> {
    return this.contractRepository.find({
      where: { accountId, deletedAt: IsNull() },
      order: { startDate: 'DESC' },
    });
  }

  async getContractById(accountId: string, contractId: string): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }
    return contract;
  }

  async createContract(dto: CreateContractDto, actorId: string): Promise<Contract> {
    // Verify account exists (accountId is set by the controller from the URL param)
    if (!dto.accountId) {
      throw new BadRequestException('accountId is required');
    }
    await this.findById(dto.accountId);

    const contract = this.contractRepository.create({
      ...dto,
      createdBy: actorId,
    });

    const saved = await this.contractRepository.save(contract);

    // Seed an initial headcount history record so the Headcount History page
    // shows the contracted headcount immediately after contract creation,
    // rather than displaying 0 until the first manual headcount update.
    if (saved.contractedHeadcount > 0) {
      const initialHeadcount = this.headcountHistoryRepository.create({
        accountId: saved.accountId,
        contractId: saved.id,
        headcount: saved.contractedHeadcount,
        separatedEmployees: 0,
        effectiveDate: new Date(saved.startDate),
        source: 'contract_creation',
        notes: `Initial headcount set from contract ${saved.contractNumber}`,
        createdBy: actorId,
      });
      await this.headcountHistoryRepository.save(initialHeadcount);
    }

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'contract',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  /**
   * Update an existing contract.
   *
   * Decision (Sprint 2 — Req 2.10): Extension vs. Renewal
   * - **Extension**: update the existing contract's `endDate` (and optionally `sessionLimit`).
   *   Use this method directly with the updated date fields.
   * - **Renewal**: create a NEW contract record with a new `contractNumber` and date range.
   *   The old contract should remain in its current state (e.g. `expired`) for audit history.
   *
   * Do NOT reuse the old contract ID for a renewal — always create a fresh record via `createContract()`.
   */
  async updateContract(
    accountId: string,
    id: string,
    dto: UpdateContractDto,
    actorId: string,
  ): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id, accountId, deletedAt: IsNull() },
    });

    if (!contract) {
      throw new NotFoundException(`Contract ${id} not found`);
    }

    const oldValue = { ...contract };
    Object.assign(contract, dto, { updatedBy: actorId });
    const updated = await this.contractRepository.save(contract);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'contract',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async getHeadcountHistory(accountId: string, contractId?: string): Promise<HeadcountHistory[]> {
    return this.headcountHistoryRepository.find({
      where: {
        accountId,
        ...(contractId ? { contractId } : {}),
      },
      order: { effectiveDate: 'DESC' },
    });
  }

  /**
   * Get the active contract for an account.
   * Returns null if no active contract exists.
   *
   * POLICY (Sprint 2 — multiple active contracts allowed):
   * An account may have more than one contract in `status: 'active'` simultaneously
   * (e.g. overlapping renewal periods). The application-level uniqueness guard that
   * previously blocked a second activation was intentionally removed.
   * `findOne` will return whichever active contract the query planner returns first.
   * Callers that need a deterministic result must order by `startDate DESC` or
   * resolve ambiguity at the call site. A DB-level unique partial index should be
   * added if single-active-contract semantics are required in the future.
   */
  async getActiveContract(accountId: string): Promise<Contract | null> {
    return this.contractRepository.findOne({
      where: { accountId, status: 'active', deletedAt: IsNull() },
      order: { startDate: 'DESC' },
    });
  }

  // --- POC Management ---

  async getPocs(accountId: string): Promise<AccountPoc[]> {
    await this.findById(accountId);
    return this.pocRepository.find({
      where: { accountId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async createPoc(
    accountId: string,
    dto: CreateAccountPocDto,
    actorId: string,
  ): Promise<AccountPoc> {
    const account = await this.findById(accountId);

    // 1. Look up the HR role
    const hrRole = await this.roleRepository.findOne({
      where: { name: ACCOUNT_POC_ROLE_NAME, deletedAt: IsNull() },
    });
    if (!hrRole) {
      this.logger.error(
        `POC creation failed: role "${ACCOUNT_POC_ROLE_NAME}" not found in roles table. Ensure database seeds have been run.`,
      );
      throw new BadRequestException(
        `HR role (${ACCOUNT_POC_ROLE_NAME}) not found — please ensure the database is seeded.`,
      );
    }

    // 2. Create a linked system user with the HR role and isHrPoc=true.
    //    UsersService.create() handles: email uniqueness check, password hashing,
    //    invitation email (when no password provided), role sync, audit log, and
    //    cache invalidation. No password is passed so a secure temp password is
    //    auto-generated and emailed to the POC.
    let user: { id: string };
    try {
      user = await this.usersService.create(
        {
          email: dto.email,
          firstName: dto.firstName,
          lastName: dto.lastName,
          roleId: hrRole.id,
          isHrPoc: true,
          isActive: dto.isActive ?? true,
          accountId,
        },
        actorId,
      );
    } catch (err) {
      if (err instanceof ConflictException) {
        throw new ConflictException(
          `A user with this email already exists. Each POC must have a unique email address.`,
        );
      }
      throw err;
    }

    // 3. Generate POC code and create the POC record linked to the user
    const code = await this.generatePocCode(account);
    const poc = this.pocRepository.create({
      ...dto,
      code,
      accountId,
      userId: user.id,
      status: 'pending',
      createdBy: actorId,
    });

    let saved: AccountPoc;
    try {
      saved = await this.pocRepository.save(poc);
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        // NOTE: At this point usersService.create() has already succeeded and an
        // invitation email has been sent. The operation is NOT self-recoverable —
        // a plain retry will fail with "email already exists". The linked user
        // account must be removed from User Management before the operator can
        // retry with the same email address.
        throw new ConflictException(
          'POC code collision during save. A linked user account was created — ' +
            'please delete it from User Management before retrying.',
        );
      }
      throw err;
    }

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'account_poc',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  // --- Program Scope Management ---

  async getScopes(accountId: string, contractId: string): Promise<ProgramScope[]> {
    await this.findById(accountId);
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }
    return this.programScopeRepository.find({
      where: { contractId, deletedAt: IsNull() },
      relations: ['serviceCode'],
      order: { createdAt: 'DESC' },
    });
  }

  async createScope(
    accountId: string,
    contractId: string,
    dto: CreateProgramScopeDto,
    actorId: string,
  ): Promise<ProgramScope> {
    await this.findById(accountId);
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }

    const scope = this.programScopeRepository.create({
      ...dto,
      contractId,
      createdBy: actorId,
    });
    const saved = await this.programScopeRepository.save(scope);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'program_scope',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  /**
   * Transition a contract's status through the allowed FSM:
   *   draft → active → expired | terminated
   *
   * POLICY — multiple active contracts per account:
   * The uniqueness guard that previously blocked activating a contract when another
   * was already active has been intentionally removed (Sprint 2 design decision).
   * Multiple contracts on the same account may hold `status: 'active'` concurrently
   * (e.g. during overlapping renewal windows). If single-active semantics are needed
   * in the future, add a DB partial unique index:
   *   CREATE UNIQUE INDEX ON contracts (account_id) WHERE status = 'active' AND deleted_at IS NULL
   */
  async updateContractStatus(
    accountId: string,
    contractId: string,
    newStatus: string,
    actorId: string,
  ): Promise<Contract> {
    await this.findById(accountId);
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }

    const validTransitions: Record<string, string[]> = {
      draft: ['active'],
      active: ['expired', 'terminated'],
      expired: [],
      terminated: [],
    };

    const allowed = validTransitions[contract.status] ?? [];
    if (!allowed.includes(newStatus)) {
      throw new BadRequestException(
        `Cannot transition contract status from '${contract.status}' to '${newStatus}'`,
      );
    }

    const oldValue = { ...contract };
    contract.status = newStatus;
    contract.updatedBy = actorId;
    const updated = await this.contractRepository.save(contract);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'contract',
      entityId: contractId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async updatePoc(
    accountId: string,
    pocId: string,
    dto: UpdateAccountPocDto,
    actorId: string,
  ): Promise<AccountPoc> {
    await this.findById(accountId);
    const poc = await this.pocRepository.findOne({
      where: { id: pocId, accountId, deletedAt: IsNull() },
    });
    if (!poc) {
      throw new NotFoundException(`POC ${pocId} not found`);
    }
    const oldValue = { ...poc };
    Object.assign(poc, dto, { updatedBy: actorId });
    const updated = await this.pocRepository.save(poc);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account_poc',
      entityId: pocId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async deletePoc(accountId: string, pocId: string, actorId: string): Promise<void> {
    await this.findById(accountId);
    const poc = await this.pocRepository.findOne({
      where: { id: pocId, accountId, deletedAt: IsNull() },
    });
    if (!poc) {
      throw new NotFoundException(`POC ${pocId} not found`);
    }
    await this.pocRepository.softDelete(pocId);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'account_poc',
      entityId: pocId,
      actorId,
      oldValue: poc,
    });
  }

  /** Minimum seconds between resend-invite calls for the same POC. */
  private static readonly POC_RESEND_COOLDOWN_SECONDS = 60;
  /** In-memory cooldown tracker: pocId → last send timestamp (epoch ms). */
  private readonly lastPocCredentialSend = new Map<string, number>();

  /**
   * Re-send welcome/credential email for an existing POC.
   * Mirrors the employee `triggerCredentialEmail` pattern:
   * - Enforces a 60-second cooldown per POC to prevent spam.
   * - Delegates to UsersService.reinvite() to reset temp password + queue email.
   */
  async triggerPocCredentialEmail(
    accountId: string,
    pocId: string,
    actorId: string,
  ): Promise<{ queued: boolean; cooldownSeconds: number }> {
    await this.findById(accountId);
    const poc = await this.pocRepository.findOne({
      where: { id: pocId, accountId, deletedAt: IsNull() },
    });
    if (!poc) {
      throw new NotFoundException(`POC ${pocId} not found`);
    }

    if (!poc.email) {
      throw new BadRequestException('Cannot send credentials — POC has no email address.');
    }

    // Cooldown check — prevent rapid resends
    const lastSend = this.lastPocCredentialSend.get(pocId);
    if (lastSend) {
      const elapsed = (Date.now() - lastSend) / 1000;
      const remaining = Math.ceil(AccountsService.POC_RESEND_COOLDOWN_SECONDS - elapsed);
      if (remaining > 0) {
        throw new BadRequestException(
          `Please wait ${remaining} seconds before resending the invite.`,
        );
      }
    }

    // Delegate to UsersService.reinvite() — resets temp password + queues welcome email.
    // Same as employee flow's createLinkedUser when user already exists.
    await this.usersService.reinvite(poc.email);

    // Record send time for cooldown
    this.lastPocCredentialSend.set(pocId, Date.now());

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account_poc',
      entityId: pocId,
      actorId,
      newValue: { action: 'credentials_email_queued' },
    });

    return { queued: true, cooldownSeconds: AccountsService.POC_RESEND_COOLDOWN_SECONDS };
  }

  async submitHeadcount(
    accountId: string,
    contractId: string,
    dto: SubmitHeadcountDto,
    actorId: string,
  ): Promise<HeadcountHistory> {
    await this.findById(accountId);

    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }

    const record = this.headcountHistoryRepository.create({
      accountId,
      contractId,
      headcount: dto.headcount,
      separatedEmployees: dto.separatedEmployees ?? 0,
      effectiveDate: new Date(dto.effectiveDate),
      source: 'manual',
      notes: dto.notes,
      createdBy: actorId,
    });
    const saved = await this.headcountHistoryRepository.save(record);

    // Update contracted headcount on the contract
    const contractOldValue = { ...contract };
    contract.contractedHeadcount = dto.headcount;
    contract.updatedBy = actorId;
    const savedContract = await this.contractRepository.save(contract);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'headcount_history',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'contract',
      entityId: contract.id,
      actorId,
      oldValue: contractOldValue,
      newValue: savedContract,
    });

    return saved;
  }

  async updateScope(
    accountId: string,
    contractId: string,
    scopeId: string,
    dto: UpdateProgramScopeDto,
    actorId: string,
  ): Promise<ProgramScope> {
    await this.findById(accountId);
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }
    const scope = await this.programScopeRepository.findOne({
      where: { id: scopeId, contractId, deletedAt: IsNull() },
    });
    if (!scope) {
      throw new NotFoundException(`Program scope ${scopeId} not found`);
    }
    const oldValue = { ...scope };
    Object.assign(scope, dto, { updatedBy: actorId });
    const updated = await this.programScopeRepository.save(scope);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'program_scope',
      entityId: scopeId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async deleteScope(
    accountId: string,
    contractId: string,
    scopeId: string,
    actorId: string,
  ): Promise<void> {
    await this.findById(accountId);
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, accountId, deletedAt: IsNull() },
    });
    if (!contract) {
      throw new NotFoundException(`Contract ${contractId} not found`);
    }
    const scope = await this.programScopeRepository.findOne({
      where: { id: scopeId, contractId, deletedAt: IsNull() },
    });
    if (!scope) {
      throw new NotFoundException(`Program scope ${scopeId} not found`);
    }
    await this.programScopeRepository.softDelete(scopeId);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'program_scope',
      entityId: scopeId,
      actorId,
      oldValue: scope,
    });
  }

  async updateBranding(
    accountId: string,
    field: 'brandColor' | 'logoUrl' | 'secondaryLogoUrl' | 'faviconUrl',
    value: string,
    actorId: string,
  ): Promise<Account> {
    const account = await this.findById(accountId);
    const oldValue = { ...account };
    account[field] = value;
    account.updatedBy = actorId;
    const updated = await this.accountRepository.save(account);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account',
      entityId: accountId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  private async validateParentAccount(parentAccountId: string, accountId?: string): Promise<void> {
    const parent = await this.accountRepository.findOne({
      where: { id: parentAccountId, deletedAt: IsNull() },
    });
    if (!parent) {
      throw new BadRequestException(`Parent account ${parentAccountId} not found`);
    }
    // Prevent sub-sub-accounts (max 1 level depth)
    if (parent.parentAccountId) {
      throw new BadRequestException(
        'Cannot create a sub-account under another sub-account. Only one level of nesting is allowed.',
      );
    }
    // Prevent self-reference
    if (accountId && parentAccountId === accountId) {
      throw new BadRequestException('An account cannot be its own parent');
    }
  }

  /**
   * Generate a unique POC code: POC-<accountShortCode>-<sequential>.
   * Uses the account's companyCode (first 6 chars) and a sequential counter.
   *
   * Accepts the already-fetched Account entity from `createPoc()` — no second DB
   * round-trip for the same row.
   *
   * KNOWN LIMITATION: race condition in concurrent requests — two calls may read
   * the same count and generate the same code. Mitigated by the DB unique constraint
   * on `account_pocs.code` (PostgreSQL error 23505), caught in `createPoc()` which
   * throws ConflictException with a message explaining that the linked user account
   * must be removed before retrying (the user row is already created by that point).
   * Acceptable for current low-frequency POC creation. Future fix: use a DB sequence
   * or UUID-based suffix (e.g. POC-ABC-<nanoid>).
   *
   * NOTE: Soft-deleted POCs are intentionally included in the count to prevent code
   * reuse after deletion — sequence numbers are monotonic and never recycled.
   */
  private async generatePocCode(account: Account): Promise<string> {
    const prefix = account.companyCode ? account.companyCode.slice(0, 6).toUpperCase() : 'GEN';

    const existingCount = await this.pocRepository.count({
      where: { accountId: account.id },
    });

    const seq = String(existingCount + 1).padStart(3, '0');
    return `POC-${prefix}-${seq}`;
  }
}
