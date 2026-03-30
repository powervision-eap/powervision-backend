import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { ContentService } from './content.service';
import { Faq, Account, Contract, ProgramScope } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createAccount, createContract } from '../../../test/utils/fixtures';

describe('ContentService', () => {
  let service: ContentService;
  let faqRepository: ReturnType<typeof createMockRepository>;
  let accountRepository: ReturnType<typeof createMockRepository>;
  let contractRepository: ReturnType<typeof createMockRepository>;
  let programScopeRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockFaq: Partial<Faq> = {
    id: 'faq-uuid',
    category: 'general',
    question: 'What is EAP?',
    answer: 'Employee Assistance Program',
    sortOrder: 1,
    isActive: true,
    deletedAt: null,
    createdBy: 'actor-uuid',
  };

  const mockAccount = createAccount({
    id: 'account-uuid',
    name: 'Test Company',
  });

  const mockContract = {
    ...createContract({
      id: 'contract-uuid',
      accountId: 'account-uuid',
      startDate: new Date('2024-01-01'),
      endDate: new Date('2024-12-31'),
    }),
    programType: 'comprehensive',
    dependentsIncluded: true,
  };

  const mockProgramScope: Partial<ProgramScope> = {
    id: 'scope-uuid',
    contractId: 'contract-uuid',
    serviceCodeId: 'service-code-uuid',
    sessionsIncludedEmployee: 5,
    sessionsIncludedDependent: 0,
    mode: 'virtual',
    isActive: true,
    deletedAt: null,
  };

  beforeEach(async () => {
    faqRepository = createMockRepository();
    accountRepository = createMockRepository();
    contractRepository = createMockRepository();
    programScopeRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentService,
        {
          provide: getRepositoryToken(Faq),
          useValue: faqRepository,
        },
        {
          provide: getRepositoryToken(Account),
          useValue: accountRepository,
        },
        {
          provide: getRepositoryToken(Contract),
          useValue: contractRepository,
        },
        {
          provide: getRepositoryToken(ProgramScope),
          useValue: programScopeRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<ContentService>(ContentService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getFaqs', () => {
    it('should return active FAQs ordered by category and sortOrder', async () => {
      const faqs = [mockFaq];
      faqRepository.find.mockResolvedValue(faqs);

      const result = await service.getFaqs();

      expect(result).toEqual(faqs);
      expect(faqRepository.find).toHaveBeenCalledWith({
        where: { isActive: true, deletedAt: IsNull() },
        order: { category: 'ASC', sortOrder: 'ASC' },
      });
    });

    it('should return empty array when no FAQs exist', async () => {
      faqRepository.find.mockResolvedValue([]);

      const result = await service.getFaqs();

      expect(result).toEqual([]);
    });

    it('should return multiple FAQs in correct order', async () => {
      const faqs = [
        { ...mockFaq, id: 'faq-1', category: 'billing', sortOrder: 1 },
        { ...mockFaq, id: 'faq-2', category: 'billing', sortOrder: 2 },
        { ...mockFaq, id: 'faq-3', category: 'general', sortOrder: 1 },
      ];
      faqRepository.find.mockResolvedValue(faqs);

      const result = await service.getFaqs();

      expect(result).toEqual(faqs);
      expect(result[0].category).toBe('billing');
    });

    it('should not return inactive FAQs', async () => {
      const activeFaq = { ...mockFaq, id: 'active-uuid' };
      faqRepository.find.mockResolvedValue([activeFaq]);

      const result = await service.getFaqs();

      expect(result).toEqual([activeFaq]);
      expect(result).toHaveLength(1);
    });
  });

  describe('getFaqsByCategory', () => {
    it('should return FAQs filtered by category', async () => {
      const faqs = [mockFaq];
      faqRepository.find.mockResolvedValue(faqs);

      const result = await service.getFaqsByCategory('general');

      expect(result).toEqual(faqs);
      expect(faqRepository.find).toHaveBeenCalledWith({
        where: { category: 'general', isActive: true, deletedAt: IsNull() },
        order: { sortOrder: 'ASC' },
      });
    });

    it('should return empty array when no FAQs exist for category', async () => {
      faqRepository.find.mockResolvedValue([]);

      const result = await service.getFaqsByCategory('nonexistent');

      expect(result).toEqual([]);
    });

    it('should filter correctly by different categories', async () => {
      const billingFaqs = [
        { ...mockFaq, id: 'faq-1', category: 'billing' },
        { ...mockFaq, id: 'faq-2', category: 'billing' },
      ];
      faqRepository.find.mockResolvedValue(billingFaqs);

      const result = await service.getFaqsByCategory('billing');

      expect(result).toEqual(billingFaqs);
      expect(result).toHaveLength(2);
    });
  });

  describe('createFaq', () => {
    const createDto = {
      category: 'services',
      question: 'How many sessions?',
      answer: 'Typically 5 sessions',
      sortOrder: 10,
    };

    it('should create a new FAQ with isActive true', async () => {
      faqRepository.create.mockImplementation((dto) => dto);
      faqRepository.save.mockResolvedValue({
        id: 'new-faq-uuid',
        ...createDto,
        isActive: true,
        createdBy: 'actor-uuid',
      });

      const result = await service.createFaq(createDto, 'actor-uuid');

      expect(result.isActive).toBe(true);
      expect(result.category).toBe('services');
      expect(faqRepository.create).toHaveBeenCalledWith({
        ...createDto,
        isActive: true,
        createdBy: 'actor-uuid',
      });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'faq',
        entityId: 'new-faq-uuid',
        actorId: 'actor-uuid',
      });
    });

    it('should create FAQ with default sortOrder if not provided', async () => {
      const dtoWithoutSort = {
        category: 'general',
        question: 'Test question',
        answer: 'Test answer',
      };
      faqRepository.create.mockImplementation((dto) => ({ ...dto, sortOrder: 0 }));
      faqRepository.save.mockResolvedValue({
        id: 'new-faq-uuid',
        ...dtoWithoutSort,
        sortOrder: 0,
        isActive: true,
      });

      const result = await service.createFaq(dtoWithoutSort, 'actor-uuid');

      expect(result).toBeDefined();
    });
  });

  describe('updateFaq', () => {
    const updateDto = {
      question: 'Updated question?',
      answer: 'Updated answer',
      sortOrder: 20,
    };

    it('should update an existing FAQ', async () => {
      faqRepository.findOne.mockResolvedValue(mockFaq);
      faqRepository.save.mockResolvedValue({
        ...mockFaq,
        ...updateDto,
        updatedBy: 'actor-uuid',
      });

      const result = await service.updateFaq('faq-uuid', updateDto, 'actor-uuid');

      expect(result.question).toBe('Updated question?');
      expect(result.answer).toBe('Updated answer');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'faq',
        entityId: 'faq-uuid',
        actorId: 'actor-uuid',
      });
    });

    it('should throw NotFoundException when FAQ not found', async () => {
      faqRepository.findOne.mockResolvedValue(null);

      await expect(service.updateFaq('invalid-uuid', updateDto, 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.updateFaq('invalid-uuid', updateDto, 'actor-uuid')).rejects.toThrow(
        'FAQ not found',
      );
    });

    it('should update only provided fields', async () => {
      const partialUpdate = { question: 'Only question updated?' };
      faqRepository.findOne.mockResolvedValue(mockFaq);
      faqRepository.save.mockResolvedValue({
        ...mockFaq,
        question: 'Only question updated?',
      });

      const result = await service.updateFaq('faq-uuid', partialUpdate, 'actor-uuid');

      expect(result.question).toBe('Only question updated?');
      expect(result.answer).toBe(mockFaq.answer);
    });

    it('should update isActive status', async () => {
      const activeUpdate = { isActive: false };
      faqRepository.findOne.mockResolvedValue(mockFaq);
      faqRepository.save.mockResolvedValue({
        ...mockFaq,
        isActive: false,
      });

      const result = await service.updateFaq('faq-uuid', activeUpdate, 'actor-uuid');

      expect(result.isActive).toBe(false);
    });
  });

  describe('deleteFaq', () => {
    it('should soft-delete an FAQ', async () => {
      faqRepository.findOne.mockResolvedValue(mockFaq);
      faqRepository.softDelete.mockResolvedValue({ affected: 1 });

      const result = await service.deleteFaq('faq-uuid', 'actor-uuid');

      expect(faqRepository.softDelete).toHaveBeenCalledWith('faq-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'faq',
        entityId: 'faq-uuid',
        actorId: 'actor-uuid',
      });
      expect(result).toEqual({ deleted: true });
    });

    it('should throw NotFoundException when FAQ not found', async () => {
      faqRepository.findOne.mockResolvedValue(null);

      await expect(service.deleteFaq('invalid-uuid', 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException for already deleted FAQ', async () => {
      faqRepository.findOne.mockResolvedValue(null);

      await expect(service.deleteFaq('deleted-uuid', 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getEapScope', () => {
    it('should return EAP scope with all data', async () => {
      const scopes = [mockProgramScope];
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(mockContract);
      programScopeRepository.find.mockResolvedValue(scopes);

      const result = await service.getEapScope('account-uuid');

      expect(result).toEqual({
        accountName: mockAccount.name,
        companyCode: mockAccount.companyCode,
        logoUrl: mockAccount.logoUrl,
        brandColor: mockAccount.brandColor,
        contract: {
          programType: mockContract.programType,
          sessionLimit: mockContract.sessionLimit,
          dependentsIncluded: mockContract.dependentsIncluded,
          startDate: mockContract.startDate,
          endDate: mockContract.endDate,
        },
        programScopes: [
          {
            mode: mockProgramScope.mode,
            sessionsIncludedEmployee: mockProgramScope.sessionsIncludedEmployee,
            sessionsIncludedDependent: mockProgramScope.sessionsIncludedDependent,
            serviceCodeId: mockProgramScope.serviceCodeId,
          },
        ],
      });
      expect(accountRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'account-uuid', isActive: true, deletedAt: IsNull() },
      });
      expect(contractRepository.findOne).toHaveBeenCalledWith({
        where: {
          accountId: 'account-uuid',
          status: 'active',
          deletedAt: IsNull(),
        },
        order: { endDate: 'DESC' },
      });
      expect(programScopeRepository.find).toHaveBeenCalledWith({
        where: {
          contractId: mockContract.id,
          isActive: true,
          deletedAt: IsNull(),
        },
      });
    });

    it('should throw NotFoundException when account not found', async () => {
      accountRepository.findOne.mockResolvedValue(null);

      await expect(service.getEapScope('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.getEapScope('invalid-uuid')).rejects.toThrow('Account not found');
    });

    it('should return null contract when no active contract exists', async () => {
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(null);
      programScopeRepository.find.mockResolvedValue([]);

      const result = await service.getEapScope('account-uuid');

      expect(result.accountName).toBe(mockAccount.name);
      expect(result.companyCode).toBe(mockAccount.companyCode);
      expect(result.contract).toBeNull();
      expect(result.programScopes).toEqual([]);
    });

    it('should return empty scopes when contract exists but no scopes', async () => {
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(mockContract);
      programScopeRepository.find.mockResolvedValue([]);

      const result = await service.getEapScope('account-uuid');

      expect(result.contract).toEqual({
        programType: mockContract.programType,
        sessionLimit: mockContract.sessionLimit,
        dependentsIncluded: mockContract.dependentsIncluded,
        startDate: mockContract.startDate,
        endDate: mockContract.endDate,
      });
      expect(result.programScopes).toEqual([]);
    });

    it('should return multiple program scopes', async () => {
      const scopes = [
        { ...mockProgramScope, id: 'scope-1', serviceCodeId: 'sc-counseling' },
        { ...mockProgramScope, id: 'scope-2', serviceCodeId: 'sc-legal' },
        { ...mockProgramScope, id: 'scope-3', serviceCodeId: 'sc-financial' },
      ];
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(mockContract);
      programScopeRepository.find.mockResolvedValue(scopes);

      const result = await service.getEapScope('account-uuid');

      expect(result.programScopes).toHaveLength(3);
      expect(result.programScopes[0]).toEqual({
        mode: scopes[0].mode,
        sessionsIncludedEmployee: scopes[0].sessionsIncludedEmployee,
        sessionsIncludedDependent: scopes[0].sessionsIncludedDependent,
        serviceCodeId: 'sc-counseling',
      });
      expect(result.programScopes[1]).toEqual({
        mode: scopes[1].mode,
        sessionsIncludedEmployee: scopes[1].sessionsIncludedEmployee,
        sessionsIncludedDependent: scopes[1].sessionsIncludedDependent,
        serviceCodeId: 'sc-legal',
      });
      expect(result.programScopes[2]).toEqual({
        mode: scopes[2].mode,
        sessionsIncludedEmployee: scopes[2].sessionsIncludedEmployee,
        sessionsIncludedDependent: scopes[2].sessionsIncludedDependent,
        serviceCodeId: 'sc-financial',
      });
    });

    it('should only return active program scopes', async () => {
      const activeScope = { ...mockProgramScope, id: 'scope-1' };
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(mockContract);
      programScopeRepository.find.mockResolvedValue([activeScope]);

      const result = await service.getEapScope('account-uuid');

      expect(result.programScopes).toEqual([
        {
          mode: activeScope.mode,
          sessionsIncludedEmployee: activeScope.sessionsIncludedEmployee,
          sessionsIncludedDependent: activeScope.sessionsIncludedDependent,
          serviceCodeId: activeScope.serviceCodeId,
        },
      ]);
      expect(programScopeRepository.find).toHaveBeenCalledWith({
        where: expect.objectContaining({
          isActive: true,
          deletedAt: IsNull(),
        }),
      });
    });

    it('should handle soft-deleted account', async () => {
      accountRepository.findOne.mockResolvedValue(null);

      await expect(service.getEapScope('deleted-account-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should handle contract with different date ranges', async () => {
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(null);
      programScopeRepository.find.mockResolvedValue([]);

      const result = await service.getEapScope('account-uuid');

      expect(result.contract).toBeNull();
      expect(contractRepository.findOne).toHaveBeenCalledWith({
        where: expect.objectContaining({
          status: 'active',
        }),
        order: { endDate: 'DESC' },
      });
    });

    it('should return correct structure with all relationships', async () => {
      const scopes = [
        mockProgramScope,
        { ...mockProgramScope, id: 'scope-2', serviceCodeId: 'sc-legal' },
      ];
      accountRepository.findOne.mockResolvedValue(mockAccount);
      contractRepository.findOne.mockResolvedValue(mockContract);
      programScopeRepository.find.mockResolvedValue(scopes);

      const result = await service.getEapScope('account-uuid');

      expect(result).toHaveProperty('accountName');
      expect(result).toHaveProperty('companyCode');
      expect(result).toHaveProperty('logoUrl');
      expect(result).toHaveProperty('brandColor');
      expect(result).toHaveProperty('contract');
      expect(result).toHaveProperty('programScopes');
      expect(result.accountName).toBe(mockAccount.name);
      expect(result.contract).toEqual({
        programType: mockContract.programType,
        sessionLimit: mockContract.sessionLimit,
        dependentsIncluded: mockContract.dependentsIncluded,
        startDate: mockContract.startDate,
        endDate: mockContract.endDate,
      });
      expect(result.programScopes).toHaveLength(2);
      expect(result.programScopes[0]).toEqual({
        mode: scopes[0].mode,
        sessionsIncludedEmployee: scopes[0].sessionsIncludedEmployee,
        sessionsIncludedDependent: scopes[0].sessionsIncludedDependent,
        serviceCodeId: scopes[0].serviceCodeId,
      });
    });
  });
});
