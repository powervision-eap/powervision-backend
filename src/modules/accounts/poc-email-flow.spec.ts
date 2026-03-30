/**
 * POC → User → Email Flow Tests
 *
 * Verifies the critical chain: createPoc() → usersService.create() (no password)
 * → auto-generate password → queue welcome email.
 *
 * The user creation and email queueing are tested in users.service.spec.ts.
 * These tests verify the accounts service correctly wires the calls so that
 * POC creation always triggers user+email creation.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AccountsService } from './accounts.service';
import {
  Account,
  Contract,
  AccountPoc,
  ProgramScope,
  Role,
  HeadcountHistory,
  AccountDocument,
} from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createAccount } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { UsersService } from '../users/users.service';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import { ACCOUNT_POC_ROLE_NAME } from '@/common/constants/system.constants';

// ── Test Suite ────────────────────────────────────────────────────────────────

describe('POC Email Flow', () => {
  let service: AccountsService;
  let accountRepo: ReturnType<typeof createMockRepository>;
  let pocRepo: ReturnType<typeof createMockRepository>;
  let roleRepo: ReturnType<typeof createMockRepository>;
  const mockUsersService = { create: jest.fn(), findAll: jest.fn(), findById: jest.fn() };
  const mockAuditService = createMockAuditService();
  const mockBlobService = { deleteBlob: jest.fn() };
  const mockCustomFieldsService = {
    getFieldsForEntity: jest.fn(),
    getValuesForEntity: jest.fn(),
    setFieldValues: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    accountRepo = createMockRepository();
    pocRepo = createMockRepository();
    roleRepo = createMockRepository();
    const contractRepo = createMockRepository();
    const scopeRepo = createMockRepository();
    const headcountRepo = createMockRepository();
    const docRepo = createMockRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: getRepositoryToken(Account), useValue: accountRepo },
        { provide: getRepositoryToken(AccountPoc), useValue: pocRepo },
        { provide: getRepositoryToken(Contract), useValue: contractRepo },
        { provide: getRepositoryToken(ProgramScope), useValue: scopeRepo },
        { provide: getRepositoryToken(HeadcountHistory), useValue: headcountRepo },
        { provide: getRepositoryToken(AccountDocument), useValue: docRepo },
        { provide: getRepositoryToken(Role), useValue: roleRepo },
        { provide: UsersService, useValue: mockUsersService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AzureBlobService, useValue: mockBlobService },
        { provide: CustomFieldsService, useValue: mockCustomFieldsService },
      ],
    }).compile();

    service = module.get<AccountsService>(AccountsService);
  });

  const pocDto = {
    firstName: 'Maria',
    lastName: 'Santos',
    email: 'maria.santos@company.com',
    phone: '+639171234567',
    designation: 'HR Manager',
  };

  function setupForSuccess() {
    const account = createAccount({ id: 'acc-id', companyCode: 'TEST01' });
    accountRepo.findOne.mockResolvedValue(account);
    roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
    mockUsersService.create.mockResolvedValue({ id: 'user-id', email: pocDto.email });
    pocRepo.count.mockResolvedValue(0);
    pocRepo.save.mockResolvedValue({
      id: 'poc-id',
      userId: 'user-id',
      code: 'POC-TEST01-001',
      accountId: 'acc-id',
      ...pocDto,
    });
    return account;
  }

  // ── Core flow: POC → User (no password) → welcome email ──

  it('should create user WITHOUT password (triggers auto-generate + welcome email)', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    // The critical assertion: no password is passed to usersService.create()
    // When no password is provided, UsersService auto-generates one and queues
    // the welcome email with the temporary credential.
    const createCall = mockUsersService.create.mock.calls[0][0] as Record<string, unknown>;
    expect(createCall.password).toBeUndefined();
    expect(createCall.email).toBe('maria.santos@company.com');
    expect(createCall.firstName).toBe('Maria');
    expect(createCall.lastName).toBe('Santos');
  });

  it('should pass isHrPoc=true to usersService.create', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    expect(mockUsersService.create).toHaveBeenCalledWith(
      expect.objectContaining({ isHrPoc: true }),
      'actor-uuid',
    );
  });

  it('should assign the HR role to the created user', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    expect(mockUsersService.create).toHaveBeenCalledWith(
      expect.objectContaining({ roleId: 'hr-role-id' }),
      'actor-uuid',
    );
  });

  it('should NOT include phone or designation in usersService.create call', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    // phone and designation are POC-specific fields — they go to pocRepository only
    const createCall = mockUsersService.create.mock.calls[0][0] as Record<string, unknown>;
    expect(createCall.phone).toBeUndefined();
    expect(createCall.designation).toBeUndefined();
  });

  it('should link the created user to the POC record via userId', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    expect(pocRepo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-id' }));
  });

  // ── Error cases ─────────────────────────────────────────

  it('should throw BadRequestException when HR role is not seeded', async () => {
    const account = createAccount({ id: 'acc-id', companyCode: 'TEST01' });
    accountRepo.findOne.mockResolvedValue(account);
    roleRepo.findOne.mockResolvedValue(null);

    await expect(service.createPoc('acc-id', pocDto as any, 'actor-uuid')).rejects.toThrow(
      BadRequestException,
    );

    expect(mockUsersService.create).not.toHaveBeenCalled();
  });

  it('should throw ConflictException when email already exists', async () => {
    const account = createAccount({ id: 'acc-id', companyCode: 'TEST01' });
    accountRepo.findOne.mockResolvedValue(account);
    roleRepo.findOne.mockResolvedValue({ id: 'hr-role-id', name: ACCOUNT_POC_ROLE_NAME });
    mockUsersService.create.mockRejectedValue(new ConflictException('Email already exists'));

    await expect(service.createPoc('acc-id', pocDto as any, 'actor-uuid')).rejects.toThrow(
      ConflictException,
    );

    expect(pocRepo.create).not.toHaveBeenCalled();
    expect(pocRepo.save).not.toHaveBeenCalled();
  });

  it('should throw NotFoundException when account does not exist', async () => {
    accountRepo.findOne.mockResolvedValue(null);

    await expect(service.createPoc('missing-id', pocDto as any, 'actor-uuid')).rejects.toThrow(
      NotFoundException,
    );

    expect(mockUsersService.create).not.toHaveBeenCalled();
  });

  // ── isActive propagation ────────────────────────────────

  it('should propagate isActive=true (default) to usersService.create', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    expect(mockUsersService.create).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true }),
      'actor-uuid',
    );
  });

  it('should propagate isActive=false to usersService.create', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', { ...pocDto, isActive: false } as any, 'actor-uuid');

    expect(mockUsersService.create).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
      'actor-uuid',
    );
  });

  // ── Audit logging ───────────────────────────────────────

  it('should log audit event for POC creation', async () => {
    setupForSuccess();

    await service.createPoc('acc-id', pocDto as any, 'actor-uuid');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        entityType: 'account_poc',
        entityId: 'poc-id',
        actorId: 'actor-uuid',
      }),
    );
  });
});
