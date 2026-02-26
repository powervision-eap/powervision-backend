import { Injectable, NotFoundException } from '@nestjs/common';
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

    // Record initial headcount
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

    // Record headcount change
    if (dto.headcount && dto.headcount !== oldHeadcount) {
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

  async updateContract(id: string, dto: UpdateContractDto, actorId: string): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id, deletedAt: IsNull() },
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
}
