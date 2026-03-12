import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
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

    // Do not record a zero headcount at creation — no prior state exists to compare against.
    // On update, headcount: 0 is meaningful (workforce zeroed out) and is explicitly captured
    // via the `!== undefined` guard in update() to avoid silently dropping the change.
    if (dto.headcount > 0) {
      await this.headcountHistoryRepository.save({
        accountId: saved.id,
        headcount: dto.headcount,
        effectiveDate: new Date(),
        source: 'manual',
        createdBy: actorId,
      });
    }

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

    const oldHeadcount = account.headcount;

    Object.assign(account, dto, { updatedBy: actorId });
    const updated = await this.accountRepository.save(account);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account',
      entityId: id,
      actorId,
      oldValue: account,
      newValue: updated,
    });

    // Record headcount change (use !== undefined so headcount: 0 is captured)
    if (dto.headcount !== undefined && dto.headcount !== oldHeadcount) {
      await this.headcountHistoryRepository.save({
        accountId: id,
        headcount: dto.headcount,
        effectiveDate: new Date(),
        source: 'manual',
        createdBy: actorId,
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

  async createContract(dto: CreateContractDto, actorId: string): Promise<Contract> {
    // Verify account exists
    await this.findById(dto.accountId);

    const contract = this.contractRepository.create({
      ...dto,
      createdBy: actorId,
    });

    const saved = await this.contractRepository.save(contract);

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

  async getHeadcountHistory(accountId: string): Promise<HeadcountHistory[]> {
    return this.headcountHistoryRepository.find({
      where: { accountId },
      order: { effectiveDate: 'DESC' },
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
    await this.findById(accountId);

    const poc = this.pocRepository.create({
      ...dto,
      accountId,
      createdBy: actorId,
    });
    const saved = await this.pocRepository.save(poc);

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

    // Only one active contract per account
    if (newStatus === 'active') {
      const existingActive = await this.contractRepository.findOne({
        where: { accountId, status: 'active', deletedAt: IsNull() },
      });
      if (existingActive && existingActive.id !== contractId) {
        throw new BadRequestException('Account already has an active contract');
      }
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
    dto: SubmitHeadcountDto,
    actorId: string,
  ): Promise<HeadcountHistory> {
    const account = await this.findById(accountId);

    const record = this.headcountHistoryRepository.create({
      accountId,
      headcount: dto.headcount,
      effectiveDate: new Date(dto.effectiveDate),
      source: 'manual',
      notes: dto.notes,
      createdBy: actorId,
    });
    const saved = await this.headcountHistoryRepository.save(record);

    // Update account headcount
    account.headcount = dto.headcount;
    account.updatedBy = actorId;
    await this.accountRepository.save(account);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'headcount_history',
      entityId: saved.id,
      actorId,
      newValue: saved,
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
}
