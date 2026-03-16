import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Account, Contract, HeadcountHistory, AccountPoc, ProgramScope } from '@/database/entities';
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
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class AccountsService {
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
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateAccountDto, actorId: string): Promise<Account> {
    const account = this.accountRepository.create({
      ...dto,
      createdBy: actorId,
    });

    const saved = await this.accountRepository.save(account);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'account',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<Account>> {
    const [data, total] = await this.accountRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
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

    const code = await this.generatePocCode(account);
    const poc = this.pocRepository.create({
      ...dto,
      code,
      accountId,
      createdBy: actorId,
    });

    let saved: AccountPoc;
    try {
      saved = await this.pocRepository.save(poc);
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        throw new ConflictException('POC code collision — please retry');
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
   * throws ConflictException('POC code collision — please retry').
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
