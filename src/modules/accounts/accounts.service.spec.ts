import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { IsNull, Not, ILike } from 'typeorm';
import { AccountsService } from './accounts.service';
import {
  Account,
  Contract,
  HeadcountHistory,
  AccountPoc,
  ProgramScope,
  AccountDocument,
  Role,
} from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createAccount } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { UsersService } from '../users/users.service';
import { ACCOUNT_POC_ROLE_NAME } from '@/common/constants/system.constants';

describe('AccountsService', () => {
  let service: AccountsService;
  let accountRepo: ReturnType<typeof createMockRepository>;
  let contractRepo: ReturnType<typeof createMockRepository>;
  let headcountHistoryRepo: ReturnType<typeof createMockRepository>;
  let pocRepo: ReturnType<typeof createMockRepository>;
  let programScopeRepo: ReturnType<typeof createMockRepository>;
  let documentRepo: ReturnType<typeof createMockRepository>;
  let roleRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;
  // Transactional entity manager mock — used by update() which wraps saves in a transaction
  let mockManager: { save: jest.Mock; find: jest.Mock };
  let mockUsersService: { create: jest.Mock };

  beforeEach(async () => {
    accountRepo = createMockRepository();
    contractRepo = createMockRepository();
    headcountHistoryRepo = createMockRepository();
    pocRepo = createMockRepository();
    programScopeRepo = createMockRepository();
    documentRepo = createMockRepository();
    roleRepo = createMockRepository();
    auditService = createMockAuditService();
    mockUsersService = { create: jest.fn() };

    // Wire the transactional manager so update() calls execute synchronously in tests.
    // Cast required because createMockRepository() type doesn't declare `manager`.
    mockManager = { save: jest.fn(), find: jest.fn() };
    (accountRepo as any).manager = {
      transaction: jest
        .fn()
        .mockImplementation((cb: (manager: typeof mockManager) => Promise<unknown>) =>
          cb(mockManager),
        ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: getRepositoryToken(Account), useValue: accountRepo },
        { provide: getRepositoryToken(Contract), useValue: contractRepo },
        { provide: getRepositoryToken(HeadcountHistory), useValue: headcountHistoryRepo },
        { provide: getRepositoryToken(AccountPoc), useValue: pocRepo },
        { provide: getRepositoryToken(ProgramScope), useValue: programScopeRepo },
        { provide: getRepositoryToken(AccountDocument), useValue: documentRepo },
        { provide: getRepositoryToken(Role), useValue: roleRepo },
        {
          provide: AzureBlobService,
          useValue: {
            uploadFile: jest.fn().mockResolvedValue(undefined),
            downloadFile: jest.fn().mockResolvedValue(Buffer.from('')),
            deleteFile: jest.fn().mockResolvedValue(undefined),
          },
        },
        { provide: AuditService, useValue: auditService },
        { provide: UsersService, useValue: mockUsersService },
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

    it('should not record headcount history on account creation', async () => {
      const dto = { name: 'Test', code: 'T01', companyCode: 'C01', industry: 'Tech' };
      accountRepo.save.mockResolvedValue({ id: 'acc-id', ...dto });

      await service.create(dto as any, 'actor-uuid');

      expect(headcountHistoryRepo.save).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when companyCode is already taken', async () => {
      accountRepo.findOne.mockResolvedValue({ id: 'existing-id', name: 'Existing Corp' });

      const dto = { name: 'New Account', companyCode: 'TAKEN-CODE', address: '123 Main St' };

      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(ConflictException);
      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(/already in use/);
      expect(accountRepo.save).not.toHaveBeenCalled();
    });

    it('should catch DB unique constraint violation (23505) as ConflictException', async () => {
      // First findOne returns null (passes app-level check), then save throws 23505 (race condition)
      accountRepo.findOne.mockResolvedValue(null);
      accountRepo.save.mockRejectedValue({ code: '23505' });

      const dto = { name: 'Race Account', companyCode: 'RACE-CODE', address: '456 Oak Ave' };

      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(ConflictException);
    });

    it('should allow creation when companyCode is not provided', async () => {
      const dto = { name: 'No Code Account', address: '789 Pine Rd' };
      const saved = { id: 'no-code-id', ...dto };
      accountRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      // checkCompanyCode should NOT be called when no code is provided
      expect(accountRepo.findOne).not.toHaveBeenCalled();
      expect(result.id).toBe('no-code-id');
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

      const query = new ListAccountsQueryDto();
      query.page = 2;
      query.limit = 20;
      await service.findAll(query);

      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
        }),
      );
    });

    it('should add parentAccountId: IsNull() to where clause when topLevelOnly is true', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      query.topLevelOnly = true;
      await service.findAll(query);

      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: expect.anything(),
            parentAccountId: IsNull(),
          }),
        }),
      );
    });

    it('should propagate parentAccountId: IsNull() into both search branches when topLevelOnly and search are both set', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      query.topLevelOnly = true;
      query.search = 'acme';
      await service.findAll(query);

      // When search is set, where becomes an array of [nameMatch, companyCodeMatch].
      // Assert both elements explicitly so a regression that omits IsNull() from
      // either branch (name or companyCode) is caught — arrayContaining alone
      // would pass if only one of the two matched.
      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: [
            expect.objectContaining({ parentAccountId: IsNull() }), // name branch
            expect.objectContaining({ parentAccountId: IsNull() }), // companyCode branch
          ],
        }),
      );
    });

    it('should NOT add parentAccountId filter when topLevelOnly is false or unset', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      // topLevelOnly defaults to false — no parentAccountId restriction
      await service.findAll(query);

      const callArg = accountRepo.findAndCount.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      expect(callArg.where).not.toHaveProperty('parentAccountId');
    });

    it('should add id: Not(excludeId) to where clause when excludeId is set', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      query.excludeId = 'excluded-uuid';
      await service.findAll(query);

      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: Not('excluded-uuid'),
          }),
        }),
      );
    });

    it('should propagate excludeId into both search branches when excludeId and search are both set', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      query.excludeId = 'excluded-uuid';
      query.search = 'acme';
      await service.findAll(query);

      const call = accountRepo.findAndCount.mock.calls[0][0] as {
        where: Array<Record<string, unknown>>;
      };
      // Use exact array (not arrayContaining) so the assertion also verifies
      // that where has exactly 2 elements — matching the topLevelOnly+search pattern.
      expect(call.where).toEqual([
        expect.objectContaining({ id: Not('excluded-uuid') }),
        expect.objectContaining({ id: Not('excluded-uuid') }),
      ]);
    });

    it('should apply both topLevelOnly and excludeId when both are set', async () => {
      accountRepo.findAndCount.mockResolvedValue([[], 0]);

      const query = new ListAccountsQueryDto();
      query.topLevelOnly = true;
      query.excludeId = 'excluded-uuid';
      await service.findAll(query);

      expect(accountRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            parentAccountId: IsNull(),
            id: Not('excluded-uuid'),
          }),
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
      const existing = createAccount({ id: 'update-id', name: 'Original Name' });
      accountRepo.findOne.mockResolvedValue(existing);
      mockManager.save.mockResolvedValue({ ...existing, name: 'Updated Name' });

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

      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.name).toBe('Original Name');
      expect(auditCall.newValue.name).toBe('Updated Name');
    });

    it('should not touch headcount history on account update', async () => {
      const existing = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(existing);
      mockManager.save.mockResolvedValue({ ...existing, name: 'New Name' });

      await service.update('acc-id', { name: 'New Name' } as any, 'actor-uuid');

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
      mockManager.save.mockResolvedValue({ ...existing, companyCode: 'ACME01' });

      await expect(
        service.update('acc-id', { companyCode: 'ACME01' } as any, 'actor-uuid'),
      ).resolves.toBeDefined();
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should allow update when companyCode is unchanged', async () => {
      const existing = createAccount({ id: 'acc-id', companyCode: 'ACME01' } as any);
      accountRepo.findOne.mockResolvedValue(existing);
      mockManager.save.mockResolvedValue({ ...existing, name: 'New Name' });

      await expect(
        service.update('acc-id', { companyCode: 'ACME01', name: 'New Name' } as any, 'actor-uuid'),
      ).resolves.toBeDefined();
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should cascade deactivation to active POCs when account is deactivated', async () => {
      const existing = createAccount({ id: 'acc-id', isActive: true });
      accountRepo.findOne.mockResolvedValue(existing);

      const activePocs = [
        { id: 'poc-1', accountId: 'acc-id', isActive: true, deletedAt: null },
        { id: 'poc-2', accountId: 'acc-id', isActive: true, deletedAt: null },
      ];
      // First manager.save call = account; subsequent calls = each POC
      mockManager.save
        .mockResolvedValueOnce({ ...existing, isActive: false })
        .mockImplementation((_, entity: any) => Promise.resolve({ ...entity }));
      mockManager.find.mockResolvedValue(activePocs);

      await service.update('acc-id', { isActive: false } as any, 'actor-uuid');

      expect(mockManager.find).toHaveBeenCalledWith(
        AccountPoc,
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-id', isActive: true }),
        }),
      );
      // 1 account audit + 2 POC audits
      expect(auditService.log).toHaveBeenCalledTimes(3);
    });

    it('should not cascade deactivation when account isActive is not changed to false', async () => {
      const existing = createAccount({ id: 'acc-id', isActive: true });
      accountRepo.findOne.mockResolvedValue(existing);
      mockManager.save.mockResolvedValue({ ...existing, name: 'New Name' });

      await service.update('acc-id', { name: 'New Name' } as any, 'actor-uuid');

      expect(mockManager.find).not.toHaveBeenCalled();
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
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'john@test.com' });
      pocRepo.count.mockResolvedValue(0);
      const dto = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        phone: '+639170000001',
      };
      pocRepo.save.mockResolvedValue({
        id: 'poc-id',
        accountId: 'acc-id',
        code: 'POC-ACME01-001',
        userId: 'user-id',
        ...dto,
      });

      const result = await service.createPoc('acc-id', dto as any, 'actor-uuid');

      expect(mockUsersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'john@test.com',
          firstName: 'John',
          lastName: 'Doe',
          roleId: 'hr-role-id',
          isHrPoc: true,
        }),
        'actor-uuid',
      );
      expect(pocRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          firstName: 'John',
          code: 'POC-ACME01-001',
          createdBy: 'actor-uuid',
          userId: 'user-id',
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

    it('should generate sequential POC codes (second POC gets -002)', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'jane@test.com' });
      pocRepo.count.mockResolvedValue(1); // already 1 existing POC
      const dto = {
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@test.com',
        phone: '+639170000002',
        designation: 'Manager',
      };
      pocRepo.save.mockResolvedValue({
        id: 'poc-id-2',
        accountId: 'acc-id',
        code: 'POC-ACME01-002',
        userId: 'user-id',
        ...dto,
      });

      const result = await service.createPoc('acc-id', dto as any, 'actor-uuid');

      expect(pocRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'POC-ACME01-002' }),
      );
      expect(result.code).toBe('POC-ACME01-002');
    });

    it('should use GEN prefix when companyCode is null', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: null });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'test@test.com' });
      pocRepo.count.mockResolvedValue(0);
      const dto = {
        firstName: 'Test',
        lastName: 'User',
        email: 'test@test.com',
        phone: '+639170000003',
        designation: 'Staff',
      };
      pocRepo.save.mockResolvedValue({
        id: 'poc-id-3',
        accountId: 'acc-id',
        code: 'POC-GEN-001',
        userId: 'user-id',
        ...dto,
      });

      await service.createPoc('acc-id', dto as any, 'actor-uuid');

      expect(pocRepo.create).toHaveBeenCalledWith(expect.objectContaining({ code: 'POC-GEN-001' }));
    });

    it('should throw NotFoundException if account does not exist', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createPoc('missing', { firstName: 'Test' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException on unique constraint violation (POC code collision)', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'john@test.com' });
      pocRepo.count.mockResolvedValue(0);
      const dto = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        phone: '+639170000001',
      };
      pocRepo.save.mockRejectedValue({ code: '23505' });

      await expect(service.createPoc('acc-id', dto as any, 'actor-uuid')).rejects.toThrow(
        ConflictException,
      );
      // usersService.create() succeeds before pocRepository.save() throws — the
      // linked user (and invitation email) are already committed at this point.
      // This assertion is intentional: it documents the known orphan-creation
      // side effect so that any future compensating cleanup is reflected here.
      expect(mockUsersService.create).toHaveBeenCalledTimes(1);
    });

    it('should re-throw unexpected errors from pocRepository.save', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'john@test.com' });
      pocRepo.count.mockResolvedValue(0);
      const dto = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        phone: '+639170000001',
      };
      const unexpectedError = new Error('DB connection lost');
      pocRepo.save.mockRejectedValue(unexpectedError);

      await expect(service.createPoc('acc-id', dto as any, 'actor-uuid')).rejects.toThrow(
        'DB connection lost',
      );
    });

    // ── New tests for POC→User auto-creation flow ──────────────────────────

    it('should throw BadRequestException if HR role is not found', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createPoc(
          'acc-id',
          {
            firstName: 'John',
            lastName: 'Doe',
            email: 'john@test.com',
            phone: '+639170000001',
            designation: 'HR Manager',
          } as any,
          'actor-uuid',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(mockUsersService.create).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if user email already exists', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockRejectedValue(new ConflictException('Email already exists'));

      await expect(
        service.createPoc(
          'acc-id',
          {
            firstName: 'John',
            lastName: 'Doe',
            email: 'existing@test.com',
            phone: '+639170000001',
            designation: 'HR Manager',
          } as any,
          'actor-uuid',
        ),
      ).rejects.toThrow(ConflictException);
      expect(pocRepo.create).not.toHaveBeenCalled();
      expect(pocRepo.save).not.toHaveBeenCalled();
    });

    it(`should create user with isHrPoc=true and ${ACCOUNT_POC_ROLE_NAME} role`, async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      pocRepo.count.mockResolvedValue(0);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'hr@test.com' });
      pocRepo.save.mockResolvedValue({
        id: 'poc-id',
        accountId: 'acc-id',
        userId: 'user-id',
        code: 'POC-ACME01-001',
      });

      const result = await service.createPoc(
        'acc-id',
        {
          firstName: 'HR',
          lastName: 'Admin',
          email: 'hr@test.com',
          phone: '+639170000001',
          designation: 'HR Manager',
        } as any,
        'actor-uuid',
      );

      expect(mockUsersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'hr@test.com',
          firstName: 'HR',
          lastName: 'Admin',
          roleId: 'hr-role-id',
          isHrPoc: true,
          isActive: true,
        }),
        'actor-uuid',
      );
      expect(result.userId).toBe('user-id');
    });

    it('should pass isActive=false to user creation when POC is inactive', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      pocRepo.count.mockResolvedValue(0);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'hr@test.com' });
      pocRepo.save.mockResolvedValue({
        id: 'poc-id',
        accountId: 'acc-id',
        userId: 'user-id',
        code: 'POC-ACME01-001',
      });

      await service.createPoc(
        'acc-id',
        {
          firstName: 'HR',
          lastName: 'Admin',
          email: 'hr@test.com',
          phone: '+639170000001',
          designation: 'HR Manager',
          isActive: false,
        } as any,
        'actor-uuid',
      );

      expect(mockUsersService.create).toHaveBeenCalledWith(
        expect.objectContaining({ isActive: false }),
        'actor-uuid',
      );
    });

    it('should not provide password to UsersService (auto-generate + email)', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      pocRepo.count.mockResolvedValue(0);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockResolvedValue({ id: 'user-id', email: 'hr@test.com' });
      pocRepo.save.mockResolvedValue({ id: 'poc-id', userId: 'user-id' });

      await service.createPoc(
        'acc-id',
        {
          firstName: 'HR',
          lastName: 'Admin',
          email: 'hr@test.com',
          phone: '+639170000001',
          designation: 'HR Manager',
        } as any,
        'actor-uuid',
      );

      const createCall = mockUsersService.create.mock.calls[0][0] as Record<string, unknown>;
      expect(createCall.password).toBeUndefined();
    });

    it('should re-throw non-ConflictException errors from UsersService', async () => {
      const account = createAccount({ id: 'acc-id', companyCode: 'ACME01' });
      accountRepo.findOne.mockResolvedValue(account);
      roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
      mockUsersService.create.mockRejectedValue(new Error('DB connection lost'));

      await expect(
        service.createPoc(
          'acc-id',
          {
            firstName: 'John',
            lastName: 'Doe',
            email: 'john@test.com',
            phone: '+639170000001',
            designation: 'HR Manager',
          } as any,
          'actor-uuid',
        ),
      ).rejects.toThrow('DB connection lost');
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
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.endDate).toBeUndefined();
      expect(auditCall.newValue.endDate).toBe('2025-12-31');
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
      contractRepo.findOne.mockResolvedValueOnce(contract);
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
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.status).toBe('draft');
      expect(auditCall.newValue.status).toBe('active');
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

    it('should allow activating a second contract when another is already active', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        status: 'draft',
        updatedBy: null,
        deletedAt: null,
      };
      contractRepo.findOne.mockResolvedValueOnce(contract);
      contractRepo.save.mockResolvedValue({ ...contract, status: 'active' });

      const result = await service.updateContractStatus(
        'acc-id',
        'contract-id',
        'active',
        'actor-uuid',
      );

      expect(result.status).toBe('active');
      expect(contractRepo.save).toHaveBeenCalled();
      expect(contractRepo.findOne).toHaveBeenCalledTimes(1); // guard is gone — only the target lookup fires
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
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.firstName).toBe('John');
      expect(auditCall.newValue.firstName).toBe('Jane');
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
          'contract-id',
          { headcount: 100, effectiveDate: '2025-03-01' },
          'actor',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if contract does not exist', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      contractRepo.findOne.mockResolvedValue(null);

      await expect(
        service.submitHeadcount(
          'acc-id',
          'missing-contract',
          { headcount: 100, effectiveDate: '2025-03-01' },
          'actor',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should create headcount history and update contract', async () => {
      const account = createAccount({ id: 'acc-id' });
      accountRepo.findOne.mockResolvedValue(account);
      const contract = {
        id: 'contract-id',
        accountId: 'acc-id',
        contractedHeadcount: 100,
        updatedBy: null,
        deletedAt: null,
      };
      contractRepo.findOne.mockResolvedValue(contract);
      const headcountRecord = {
        id: 'hc-hist-id',
        accountId: 'acc-id',
        contractId: 'contract-id',
        headcount: 150,
        effectiveDate: new Date('2025-03-01'),
        source: 'manual',
      };
      headcountHistoryRepo.create.mockReturnValue(headcountRecord);
      headcountHistoryRepo.save.mockResolvedValue(headcountRecord);
      contractRepo.save.mockResolvedValue({ ...contract, contractedHeadcount: 150 });

      const result = await service.submitHeadcount(
        'acc-id',
        'contract-id',
        { headcount: 150, effectiveDate: '2025-03-01' },
        'actor-uuid',
      );

      expect(headcountHistoryRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          contractId: 'contract-id',
          headcount: 150,
          source: 'manual',
          createdBy: 'actor-uuid',
        }),
      );
      expect(headcountHistoryRepo.save).toHaveBeenCalled();
      expect(contractRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ contractedHeadcount: 150 }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'headcount_history',
          entityId: 'hc-hist-id',
          actorId: 'actor-uuid',
        }),
      );
      // Verify contract mutation is also audit-logged
      expect(auditService.log).toHaveBeenCalledTimes(2);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'contract',
          entityId: 'contract-id',
          actorId: 'actor-uuid',
        }),
      );
      const contractAuditCall = auditService.log.mock.calls[1][0];
      expect(contractAuditCall.oldValue).not.toBe(contractAuditCall.newValue);
      expect(contractAuditCall.oldValue.contractedHeadcount).toBe(100);
      expect(contractAuditCall.newValue.contractedHeadcount).toBe(150);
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
        sessionsIncludedEmployee: 6,
        sessionsIncludedDependent: 0,
        deletedAt: null,
      };
      programScopeRepo.findOne.mockResolvedValue(scope);
      programScopeRepo.save.mockResolvedValue({ ...scope, sessionsIncludedEmployee: 10 });

      const result = await service.updateScope(
        'acc-id',
        'con-id',
        'scope-id',
        { sessionsIncludedEmployee: 10 } as any,
        'actor-uuid',
      );

      expect(result.sessionsIncludedEmployee).toBe(10);
      expect(programScopeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'program_scope',
          entityId: 'scope-id',
          actorId: 'actor-uuid',
        }),
      );
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.sessionsIncludedEmployee).toBe(6);
      expect(auditCall.newValue.sessionsIncludedEmployee).toBe(10);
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
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(auditCall.newValue);
      expect(auditCall.oldValue.brandColor).toBe('#000000');
      expect(auditCall.newValue.brandColor).toBe('#12722E');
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

  describe('sub-accounts', () => {
    describe('getSubAccounts', () => {
      it('should return direct children of a parent account', async () => {
        const parent = createAccount({ id: 'parent-id' });
        const children = [
          createAccount({ parentAccountId: 'parent-id' }),
          createAccount({ parentAccountId: 'parent-id' }),
        ];
        accountRepo.findOne.mockResolvedValue(parent);
        accountRepo.find.mockResolvedValue(children);

        const result = await service.getSubAccounts('parent-id');

        expect(result).toHaveLength(2);
        expect(accountRepo.find).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({ parentAccountId: 'parent-id' }),
            order: { name: 'ASC' },
          }),
        );
      });

      it('should throw NotFoundException for non-existent parent', async () => {
        accountRepo.findOne.mockResolvedValue(null);

        await expect(service.getSubAccounts('missing-id')).rejects.toThrow(NotFoundException);
      });
    });

    describe('validateParentAccount (via create)', () => {
      it('should throw BadRequestException if parent account not found', async () => {
        // validateParentAccount findOne returns null → parent not found
        accountRepo.findOne.mockResolvedValueOnce(null);

        await expect(
          service.create(
            { name: 'Child', companyCode: 'CHILD', parentAccountId: 'nonexistent-id' } as any,
            'actor',
          ),
        ).rejects.toThrow(BadRequestException);
      });

      it('should throw BadRequestException for sub-sub-accounts (depth > 1)', async () => {
        // Parent itself has a parentAccountId (already a sub-account)
        const subParent = createAccount({ parentAccountId: 'grandparent-id' });
        accountRepo.findOne.mockResolvedValueOnce(subParent);

        await expect(
          service.create(
            { name: 'Child', companyCode: 'CHILD', parentAccountId: subParent.id } as any,
            'actor',
          ),
        ).rejects.toThrow(BadRequestException);
      });

      it('should throw BadRequestException for self-reference via update', async () => {
        const account = createAccount({ id: 'self-id' });
        // First findOne: findById in update()
        // Second findOne: validateParentAccount parent lookup (same account)
        accountRepo.findOne.mockResolvedValueOnce(account).mockResolvedValueOnce(account);

        await expect(
          service.update('self-id', { parentAccountId: 'self-id' } as any, 'actor'),
        ).rejects.toThrow(BadRequestException);
      });
    });

    describe('update with parentAccountId', () => {
      it('should throw BadRequestException when making an account with children a sub-account', async () => {
        const parent = createAccount({ id: 'parent-id', parentAccountId: null });
        const potentialParent = createAccount({ id: 'potential-parent', parentAccountId: null });
        accountRepo.findOne
          .mockResolvedValueOnce(parent) // findById in update()
          .mockResolvedValueOnce(potentialParent); // validateParentAccount parent lookup
        accountRepo.count.mockResolvedValue(2); // has 2 existing children

        await expect(
          service.update('parent-id', { parentAccountId: 'potential-parent' } as any, 'actor'),
        ).rejects.toThrow(BadRequestException);
      });

      it('should clear parentAccountId when set to null (promote to top-level)', async () => {
        const subAccount = createAccount({ id: 'sub-id', parentAccountId: 'parent-id' });
        accountRepo.findOne.mockResolvedValue(subAccount);
        const promoted = { ...subAccount, parentAccountId: null, updatedBy: 'actor' };
        mockManager.save.mockResolvedValue(promoted);
        mockManager.find.mockResolvedValue([]); // no POCs

        const result = await service.update('sub-id', { parentAccountId: null } as any, 'actor');

        expect(result.parentAccountId).toBeNull();
      });

      it('should NOT clear parentAccountId when it is undefined in DTO (field not submitted)', async () => {
        const subAccount = createAccount({ id: 'sub-id', parentAccountId: 'parent-id' });
        accountRepo.findOne.mockResolvedValue(subAccount);
        mockManager.save.mockResolvedValue({ ...subAccount, updatedBy: 'actor' });
        mockManager.find.mockResolvedValue([]); // no POCs

        const result = await service.update('sub-id', { name: 'Renamed' } as any, 'actor');

        expect(result.parentAccountId).toBe('parent-id');
      });
    });

    describe('getAccountHierarchy', () => {
      it('should return parent and siblings when viewing a sub-account', async () => {
        const parent = createAccount({ id: 'parent-id' });
        const subAccount = createAccount({ id: 'sub-id', parentAccountId: 'parent-id' });
        const siblings = [subAccount, createAccount({ parentAccountId: 'parent-id' })];
        accountRepo.findOne
          .mockResolvedValueOnce(subAccount) // findById(accountId)
          .mockResolvedValueOnce(parent); // findById(parentAccountId)
        accountRepo.find.mockResolvedValue(siblings);

        const result = await service.getAccountHierarchy('sub-id');

        expect(result.account.id).toBe('sub-id');
        expect(result.parentAccount?.id).toBe('parent-id');
        expect(result.subAccounts).toHaveLength(2);
      });

      it('should return children when viewing a parent account', async () => {
        const parent = createAccount({ id: 'parent-id', parentAccountId: null });
        const children = [
          createAccount({ parentAccountId: 'parent-id' }),
          createAccount({ parentAccountId: 'parent-id' }),
        ];
        accountRepo.findOne.mockResolvedValueOnce(parent); // findById
        accountRepo.find.mockResolvedValue(children);

        const result = await service.getAccountHierarchy('parent-id');

        expect(result.account.id).toBe('parent-id');
        expect(result.parentAccount).toBeNull();
        expect(result.subAccounts).toHaveLength(2);
      });
    });
  });

  describe('checkCompanyCode', () => {
    it('should return available: true when code is not taken', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      const result = await service.checkCompanyCode('ACME-001');

      expect(accountRepo.findOne).toHaveBeenCalledWith({
        where: expect.objectContaining({
          companyCode: ILike('ACME-001'),
          deletedAt: IsNull(),
        }),
        select: ['id', 'name'],
      });
      expect(result).toEqual({ available: true });
    });

    it('should return available: false with existing account name when code is taken', async () => {
      accountRepo.findOne.mockResolvedValue({ id: 'existing-id', name: 'Existing Corp' });

      const result = await service.checkCompanyCode('ACME-001');

      expect(result).toEqual({ available: false, existingAccountName: 'Existing Corp' });
    });

    it('should exclude a specific account ID when provided', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await service.checkCompanyCode('ACME-001', 'exclude-id');

      expect(accountRepo.findOne).toHaveBeenCalledWith({
        where: expect.objectContaining({
          companyCode: ILike('ACME-001'),
          deletedAt: IsNull(),
          id: Not('exclude-id'),
        }),
        select: ['id', 'name'],
      });
    });

    it('should not include id filter when excludeAccountId is not provided', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await service.checkCompanyCode('ACME-001');

      const callArgs = accountRepo.findOne.mock.calls[0][0];
      expect(callArgs.where.id).toBeUndefined();
    });
  });
});
