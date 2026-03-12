import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { AccountsService } from './accounts.service';
import { Account, Contract, HeadcountHistory, AccountPoc, ProgramScope } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createAccount } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

describe('AccountsService', () => {
  let service: AccountsService;
  let accountRepo: ReturnType<typeof createMockRepository>;
  let contractRepo: ReturnType<typeof createMockRepository>;
  let headcountHistoryRepo: ReturnType<typeof createMockRepository>;
  let pocRepo: ReturnType<typeof createMockRepository>;
  let programScopeRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    accountRepo = createMockRepository();
    contractRepo = createMockRepository();
    headcountHistoryRepo = createMockRepository();
    pocRepo = createMockRepository();
    programScopeRepo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: getRepositoryToken(Account), useValue: accountRepo },
        { provide: getRepositoryToken(Contract), useValue: contractRepo },
        { provide: getRepositoryToken(HeadcountHistory), useValue: headcountHistoryRepo },
        { provide: getRepositoryToken(AccountPoc), useValue: pocRepo },
        { provide: getRepositoryToken(ProgramScope), useValue: programScopeRepo },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<AccountsService>(AccountsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new account and log audit', async () => {
      const dto = {
        name: 'Test Account',
        code: 'TEST001',
        companyCode: 'COMP001',
        industry: 'Technology',
        headcount: 100,
      };
      const saved = { id: 'new-account-id', ...dto };

      accountRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      expect(accountRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Test Account',
          code: 'TEST001',
          createdBy: 'actor-uuid',
        }),
      );
      expect(accountRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'account',
          entityId: 'new-account-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('new-account-id');
    });

    it('should record initial headcount if headcount > 0', async () => {
      const dto = {
        name: 'Test',
        code: 'T01',
        companyCode: 'C01',
        industry: 'Tech',
        headcount: 50,
      };
      accountRepo.save.mockResolvedValue({ id: 'acc-id', ...dto });

      await service.create(dto as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          headcount: 50,
          source: 'manual',
          createdBy: 'actor-uuid',
        }),
      );
    });

    it('should not record headcount if headcount is 0', async () => {
      const dto = { name: 'Test', code: 'T01', companyCode: 'C01', industry: 'Tech', headcount: 0 };
      accountRepo.save.mockResolvedValue({ id: 'acc-id', ...dto });

      await service.create(dto as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should use default page and limit when not provided', async () => {
      const accounts = [createAccount(), createAccount()];
      accountRepo.findAndCount.mockResolvedValue([accounts, 2]);

      const result = await service.findAll();

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: expect.anything() }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('should handle page 2 correctly', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 20);

      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
        }),
      );
    });
  });

  describe('findById', () => {
    it('should return account by ID', async () => {
      const account = createAccount({ id: 'test-id' });
      accountRepo.findOne.mockResolvedValue(account);

      const result = await service.findById('test-id');

      expect(result.id).toBe('test-id');
      expect(accountRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'test-id' }),
        }),
      );
    });

    it('should throw NotFoundException if account not found', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(service.findById('missing-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update account and log audit', async () => {
      const existing = createAccount({ id: 'update-id', headcount: 100 });
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, name: 'Updated Name' });

      const result = await service.update(
        'update-id',
        { name: 'Updated Name' } as any,
        'actor-uuid',
      );

      expect(result.name).toBe('Updated Name');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account',
          entityId: 'update-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should record headcount change if headcount is updated', async () => {
      const existing = createAccount({ id: 'hc-id', headcount: 100 });
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, headcount: 150 });

      await service.update('hc-id', { headcount: 150 } as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'hc-id',
          headcount: 150,
          source: 'manual',
          createdBy: 'actor-uuid',
        }),
      );
    });

    it('should record headcount history when headcount is updated to 0', async () => {
      const existing = createAccount({ id: 'hc-id', headcount: 50 });
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, headcount: 0 });

      await service.update('hc-id', { headcount: 0 } as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'hc-id',
          headcount: 0,
          source: 'manual',
          createdBy: 'actor-uuid',
        }),
      );
    });

    it('should not record headcount if unchanged', async () => {
      const existing = createAccount({ id: 'hc-id', headcount: 100 });
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, name: 'New Name' });

      await service.update('hc-id', { name: 'New Name' } as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(service.update('missing', { name: 'Test' } as any, 'actor')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if companyCode is changed after creation', async () => {
      const existing = createAccount({ id: 'acc-id', companyCode: 'ACME01' } as any);
      accountRepo.findOne.mockResolvedValue(existing);

      const rejection = service.update('acc-id', { companyCode: 'NEWCODE' } as any, 'actor-uuid');
      await expect(rejection).rejects.toBeInstanceOf(BadRequestException);
      await expect(rejection).rejects.toMatchObject({
        message: expect.stringMatching(/cannot be changed/i),
      });
    });

    it('should allow setting companyCode if it was null (first assignment)', async () => {
      const existing = createAccount({ id: 'acc-id', companyCode: null } as any);
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, companyCode: 'ACME01' });

      await expect(
        service.update('acc-id', { companyCode: 'ACME01' } as any, 'actor-uuid'),
      ).resolves.toBeDefined();
      expect(accountRepo.save).toHaveBeenCalled();
    });

    it('should allow update when companyCode is unchanged', async () => {
      const existing = createAccount({ id: 'acc-id', companyCode: 'ACME01', headcount: 50 } as any);
      accountRepo.findOne.mockResolvedValue(existing);
      accountRepo.save.mockResolvedValue({ ...existing, name: 'New Name' });

      await expect(
        service.update('acc-id', { companyCode: 'ACME01', name: 'New Name' } as any, 'actor-uuid'),
      ).resolves.toBeDefined();
      expect(accountRepo.save).toHaveBeenCalled();
    });
  });

  describe('softDelete', () => {
    it('should soft-delete account and log audit', async () => {
      const account = createAccount({ id: 'del-id' });
      accountRepo.findOne.mockResolvedValue(account);

      await service.softDelete('del-id', 'actor-uuid');

      expect(accountRepo.softDelete).toHaveBeenCalledWith('del-id');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'account',
          entityId: 'del-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(service.softDelete('missing', 'actor')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getContracts', () => {
    it('should return contracts for account', async () => {
      const contracts = [
        { id: 'c1', accountId: 'acc-id', contractNumber: 'CON-001', deletedAt: null },
        { id: 'c2', accountId: 'acc-id', contractNumber: 'CON-002', deletedAt: null },
      ];
      contractRepo.find.mockResolvedValue(contracts);

      const result = await service.getContracts('acc-id');

      expect(result).toHaveLength(2);
      expect(contractRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-id' }),
        }),
      );
    });

    it('should return empty array if no contracts found', async () => {
      contractRepo.find.mockResolvedValue([]);

      const result = await service.getContracts('acc-id');

      expect(result).toEqual([]);
    });
  });

  describe('getHeadcountHistory', () => {
    it('should return headcount history for account', async () => {
      const history = [
        { id: 'h1', accountId: 'acc-id', headcount: 100, effectiveDate: new Date('2025-01-01') },
        { id: 'h2', accountId: 'acc-id', headcount: 150, effectiveDate: new Date('2025-02-01') },
      ];
      headcountHistoryRepo.find.mockResolvedValue(history);

      const result = await service.getHeadcountHistory('acc-id');

      expect(result).toHaveLength(2);
      expect(headcountHistoryRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { accountId: 'acc-id' },
        }),
      );
    });
  });

  describe('getPocs', () => {
    it('should return POCs for account', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const pocs = [
        { id: 'p1', accountId: 'acc-id', firstName: 'John', lastName: 'Doe', deletedAt: null },
        { id: 'p2', accountId: 'acc-id', firstName: 'Jane', lastName: 'Smith', deletedAt: null },
      ];
      pocRepo.find.mockResolvedValue(pocs);

      const result = await service.getPocs('acc-id');

      expect(result).toHaveLength(2);
      expect(pocRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-id' }),
        }),
      );
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(service.getPocs('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createPoc', () => {
    it('should create POC and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const dto = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        phone: '+639170000001',
      };
      pocRepo.save.mockResolvedValue({ id: 'poc-id', accountId: 'acc-id', ...dto });

      const result = await service.createPoc('acc-id', dto as any, 'actor-uuid');

      expect(pocRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          firstName: 'John',
          createdBy: 'actor-uuid',
        }),
      );
      expect(pocRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'account_poc',
          entityId: 'poc-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('poc-id');
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createPoc('missing', { firstName: 'Test' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getScopes', () => {
    it('should return program scopes for contract with serviceCode relation', async () => {
      const account = createAccount({ id: 'acc-id' });
      const contract = { id: 'con-id', accountId: 'acc-id' };
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(contract);
      const scopes = [
        { id: 's1', contractId: 'con-id', serviceCodeId: 'sc1', deletedAt: null },
        { id: 's2', contractId: 'con-id', serviceCodeId: 'sc2', deletedAt: null },
      ];
      programScopeRepo.find.mockResolvedValue(scopes);

      const result = await service.getScopes('acc-id', 'con-id');

      expect(result).toHaveLength(2);
      expect(programScopeRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ contractId: 'con-id' }),
          relations: ['serviceCode'],
        }),
      );
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(service.getScopes('missing', 'con-id')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if contract does not belong to account', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(service.getScopes('acc-id', 'wrong-contract')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createScope', () => {
    it('should create program scope and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      const contract = { id: 'con-id', accountId: 'acc-id' };
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(contract);
      const dto = { serviceCodeId: 'sc-id', sessionLimit: 10 };
      programScopeRepo.save.mockResolvedValue({ id: 'scope-id', contractId: 'con-id', ...dto });

      const result = await service.createScope('acc-id', 'con-id', dto as any, 'actor-uuid');

      expect(programScopeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          contractId: 'con-id',
          serviceCodeId: 'sc-id',
          createdBy: 'actor-uuid',
        }),
      );
      expect(programScopeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'program_scope',
          entityId: 'scope-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('scope-id');
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createScope('missing', 'con-id', { serviceCodeId: 'sc-id' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if contract does not belong to account', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createScope('acc-id', 'wrong-contract', { serviceCodeId: 'sc-id' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createContract', () => {
    it('should create contract and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const dto = {
        accountId: 'acc-id',
        contractNumber: 'CON-001',
        startDate: '2025-01-01',
        endDate: '2025-12-31',
      };
      contractRepo.save.mockResolvedValue({ id: 'contract-id', ...dto });

      const result = await service.createContract(dto as any, 'actor-uuid');

      expect(contractRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          contractNumber: 'CON-001',
          createdBy: 'actor-uuid',
        }),
      );
      expect(contractRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'contract',
          entityId: 'contract-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('contract-id');
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createContract({ accountId: 'missing', contractNumber: 'CON-001' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateContract', () => {
    it('should update contract and log audit', async () => {
      const existing = {
        id: 'contract-id',
        accountId: 'acc-id',
        contractNumber: 'CON-001',
        startDate: '2025-01-01',
      };
      accountRepo.findOne.mockResolvedValue({ id: 'acc-id' });
      contractRepo.findOne.mockResolvedValue(existing);
      contractRepo.save.mockResolvedValue({ ...existing, endDate: '2025-12-31' });

      const result = await service.updateContract(
        'acc-id',
        'contract-id',
        { endDate: '2025-12-31' } as any,
        'actor-uuid',
      );

      expect(result.endDate).toBe('2025-12-31');
      expect(contractRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'contract',
          entityId: 'contract-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if contract does not exist', async () => {
      accountRepo.findOne.mockResolvedValue({ id: 'acc-id' });
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateContract('acc-id', 'missing', { endDate: '2025-12-31' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateContractStatus', () => {
    it('should transition contract from draft to active', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        status: 'draft',
        updatedBy: null,
        deletedAt: null,
      };
      // First findOne: get contract by id+accountId, second: check for existing active
      contractRepo.findOne.mockResolvedValueOnce(contract).mockResolvedValueOnce(null); // no existing active
      contractRepo.save.mockResolvedValue({ ...contract, status: 'active' });

      const result = await service.updateContractStatus(
        'acc-id',
        'contract-id',
        'active',
        'actor-uuid',
      );

      expect(result.status).toBe('active');
      expect(contractRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'contract',
          entityId: 'contract-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw BadRequestException for invalid transition (active → draft)', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        status: 'active',
        deletedAt: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);

      await expect(
        service.updateContractStatus('acc-id', 'contract-id', 'draft', 'actor-uuid'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if another active contract exists', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        status: 'draft',
        deletedAt: null,
      };
      const existingActive = {
        id: 'other-contract-id',
        accountId: 'acc-id',
        status: 'active',
        deletedAt: null,
      };
      contractRepo.findOne.mockResolvedValueOnce(contract).mockResolvedValueOnce(existingActive);

      await expect(
        service.updateContractStatus('acc-id', 'contract-id', 'active', 'actor-uuid'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if contract not found', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateContractStatus('acc-id', 'missing-contract', 'active', 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if contract has an unknown/unmapped status', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        status: 'unknown_status', // not in the validTransitions map → ?? [] fallback
        deletedAt: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);

      await expect(
        service.updateContractStatus('acc-id', 'contract-id', 'active', 'actor-uuid'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('updatePoc', () => {
    it('should update POC and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const poc = {
        id: 'poc-id',
        accountId: 'acc-id',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        deletedAt: null,
      };
      pocRepo.findOne.mockResolvedValue(poc);
      pocRepo.save.mockResolvedValue({ ...poc, firstName: 'Jane' });

      const result = await service.updatePoc(
        'acc-id',
        'poc-id',
        { firstName: 'Jane' } as any,
        'actor-uuid',
      );

      expect(result.firstName).toBe('Jane');
      expect(pocRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account_poc',
          entityId: 'poc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if POC not found', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      pocRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updatePoc('acc-id', 'missing-poc', {} as any, 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('deletePoc', () => {
    it('should soft delete POC and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const poc = {
        id: 'poc-id',
        accountId: 'acc-id',
        firstName: 'John',
        deletedAt: null,
      };
      pocRepo.findOne.mockResolvedValue(poc);
      pocRepo.softDelete.mockResolvedValue(undefined);

      await service.deletePoc('acc-id', 'poc-id', 'actor-uuid');

      expect(pocRepo.softDelete).toHaveBeenCalledWith('poc-id');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'account_poc',
          entityId: 'poc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if POC not found', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      pocRepo.findOne.mockResolvedValue(null);

      await expect(service.deletePoc('acc-id', 'missing-poc', 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('submitHeadcount', () => {
    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.submitHeadcount(
          'missing',
          { headcount: 100, effectiveDate: '2025-03-01' },
          'actor',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should create headcount history and update account', async () => {
      const account = createAccount({ id: 'acc-id', headcount: 100 });
      accountRepo.findOne.mockResolvedValue(account);
      const headcountRecord = {
        id: 'hc-hist-id',
        accountId: 'acc-id',
        headcount: 150,
        effectiveDate: new Date('2025-03-01'),
        source: 'manual',
      };
      headcountHistoryRepo.create.mockReturnValue(headcountRecord);
      headcountHistoryRepo.save.mockResolvedValue(headcountRecord);
      accountRepo.save.mockResolvedValue({ ...account, headcount: 150 });

      const result = await service.submitHeadcount(
        'acc-id',
        { headcount: 150, effectiveDate: '2025-03-01' },
        'actor-uuid',
      );

      expect(headcountHistoryRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          headcount: 150,
          source: 'manual',
          createdBy: 'actor-uuid',
        }),
      );
      expect(headcountHistoryRepo.save).toHaveBeenCalled();
      expect(accountRepo.save).toHaveBeenCalledWith(expect.objectContaining({ headcount: 150 }));
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'headcount_history',
          entityId: 'hc-hist-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('hc-hist-id');
    });
  });

  describe('updateScope', () => {
    it('should update scope and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = { id: 'con-id', accountId: 'acc-id', deletedAt: null };
      contractRepo.findOne.mockResolvedValue(contract);
      const scope = {
        id: 'scope-id',
        contractId: 'con-id',
        serviceCodeId: 'sc-id',
        sessionsIncluded: 6,
        deletedAt: null,
      };
      programScopeRepo.findOne.mockResolvedValue(scope);
      programScopeRepo.save.mockResolvedValue({ ...scope, sessionsIncluded: 10 });

      const result = await service.updateScope(
        'acc-id',
        'con-id',
        'scope-id',
        { sessionsIncluded: 10 } as any,
        'actor-uuid',
      );

      expect(result.sessionsIncluded).toBe(10);
      expect(programScopeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'program_scope',
          entityId: 'scope-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if contract does not belong to account', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateScope('acc-id', 'other-contract', 'scope-id', {} as any, 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if scope not found', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = { id: 'con-id', accountId: 'acc-id', deletedAt: null };
      contractRepo.findOne.mockResolvedValue(contract);
      programScopeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateScope('acc-id', 'con-id', 'missing-scope', {} as any, 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteScope', () => {
    it('should soft delete scope and log audit', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = { id: 'con-id', accountId: 'acc-id', deletedAt: null };
      contractRepo.findOne.mockResolvedValue(contract);
      const scope = {
        id: 'scope-id',
        contractId: 'con-id',
        deletedAt: null,
      };
      programScopeRepo.findOne.mockResolvedValue(scope);
      programScopeRepo.softDelete.mockResolvedValue(undefined);

      await service.deleteScope('acc-id', 'con-id', 'scope-id', 'actor-uuid');

      expect(programScopeRepo.softDelete).toHaveBeenCalledWith('scope-id');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'program_scope',
          entityId: 'scope-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if contract does not belong to account', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteScope('acc-id', 'other-contract', 'scope-id', 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if scope not found', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = { id: 'con-id', accountId: 'acc-id', deletedAt: null };
      contractRepo.findOne.mockResolvedValue(contract);
      programScopeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteScope('acc-id', 'con-id', 'missing-scope', 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateBranding', () => {
    it('should update brandColor and log audit', async () => {
      const account = createAccount({ id: 'acc-id', brandColor: '#000000' });
      accountRepo.findOne.mockResolvedValue(account);
      accountRepo.save.mockResolvedValue({ ...account, brandColor: '#12722E' });

      const result = await service.updateBranding('acc-id', 'brandColor', '#12722E', 'actor-uuid');

      expect(result.brandColor).toBe('#12722E');
      expect(accountRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account',
          entityId: 'acc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should update logoUrl and log audit', async () => {
      const account = createAccount({ id: 'acc-id', logoUrl: null });
      accountRepo.findOne.mockResolvedValue(account);
      accountRepo.save.mockResolvedValue({ ...account, logoUrl: 'https://example.com/logo.png' });

      const result = await service.updateBranding(
        'acc-id',
        'logoUrl',
        'https://example.com/logo.png',
        'actor-uuid',
      );

      expect(result.logoUrl).toBe('https://example.com/logo.png');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account',
          entityId: 'acc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should update secondaryLogoUrl and log audit', async () => {
      const account = createAccount({ id: 'acc-id', secondaryLogoUrl: null } as any);
      accountRepo.findOne.mockResolvedValue(account);
      accountRepo.save.mockResolvedValue({
        ...account,
        secondaryLogoUrl: 'https://example.com/secondary.png',
      });

      const result = await service.updateBranding(
        'acc-id',
        'secondaryLogoUrl',
        'https://example.com/secondary.png',
        'actor-uuid',
      );

      expect(result.secondaryLogoUrl).toBe('https://example.com/secondary.png');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account',
          entityId: 'acc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should update faviconUrl and log audit', async () => {
      const account = createAccount({ id: 'acc-id', faviconUrl: null } as any);
      accountRepo.findOne.mockResolvedValue(account);
      accountRepo.save.mockResolvedValue({
        ...account,
        faviconUrl: 'https://example.com/favicon.ico',
      });

      const result = await service.updateBranding(
        'acc-id',
        'faviconUrl',
        'https://example.com/favicon.ico',
        'actor-uuid',
      );

      expect(result.faviconUrl).toBe('https://example.com/favicon.ico');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'account',
          entityId: 'acc-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateBranding('missing', 'brandColor', '#ffffff', 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
