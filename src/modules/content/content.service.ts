import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Faq, Account, Contract, ProgramScope } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateFaqDto, UpdateFaqDto } from './dto';

@Injectable()
export class ContentService {
  constructor(
    @InjectRepository(Faq)
    private readonly faqRepository: Repository<Faq>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(ProgramScope)
    private readonly programScopeRepository: Repository<ProgramScope>,
    private readonly auditService: AuditService,
  ) {}

  // --- FAQs ---

  async getFaqs() {
    return this.faqRepository.find({
      where: { isActive: true, deletedAt: IsNull() },
      order: { category: 'ASC', sortOrder: 'ASC' },
    });
  }

  async getFaqsByCategory(category: string) {
    return this.faqRepository.find({
      where: { category, isActive: true, deletedAt: IsNull() },
      order: { sortOrder: 'ASC' },
    });
  }

  async createFaq(dto: CreateFaqDto, actorId: string) {
    const faq = this.faqRepository.create({
      ...dto,
      isActive: true,
      createdBy: actorId,
    });
    const saved = await this.faqRepository.save(faq);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'faq',
      entityId: saved.id,
      actorId,
    });

    return saved;
  }

  async updateFaq(id: string, dto: UpdateFaqDto, actorId: string) {
    const faq = await this.faqRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!faq) {
      throw new NotFoundException('FAQ not found');
    }

    Object.assign(faq, dto);
    faq.updatedBy = actorId;

    const saved = await this.faqRepository.save(faq);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'faq',
      entityId: id,
      actorId,
    });

    return saved;
  }

  async deleteFaq(id: string, actorId: string) {
    const faq = await this.faqRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!faq) {
      throw new NotFoundException('FAQ not found');
    }

    await this.faqRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'faq',
      entityId: id,
      actorId,
    });

    return { deleted: true };
  }

  // --- EAP Scope Info (per account) ---

  async getEapScope(accountId: string) {
    const account = await this.accountRepository.findOne({
      where: { id: accountId, isActive: true, deletedAt: IsNull() },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }

    const contract = await this.contractRepository.findOne({
      where: { accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });

    const programScopes = contract
      ? await this.programScopeRepository.find({
          where: { contractId: contract.id, isActive: true, deletedAt: IsNull() },
        })
      : [];

    return {
      accountName: account.name,
      companyCode: account.companyCode,
      logoUrl: account.logoUrl,
      brandColor: account.brandColor,
      contract: contract
        ? {
            programType: contract.programType,
            sessionLimit: contract.sessionLimit,
            dependentsIncluded: contract.dependentsIncluded,
            startDate: contract.startDate,
            endDate: contract.endDate,
          }
        : null,
      programScopes: programScopes.map((ps) => ({
        mode: ps.mode,
        sessionsIncludedEmployee: ps.sessionsIncludedEmployee,
        sessionsIncludedDependent: ps.sessionsIncludedDependent,
        serviceCodeId: ps.serviceCodeId,
      })),
    };
  }
}
