import { Test, TestingModule } from '@nestjs/testing';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  CreateAccountPocDto,
  CreateProgramScopeDto,
  UpdateContractStatusDto,
  UpdateAccountPocDto,
  SubmitHeadcountDto,
  UpdateProgramScopeDto,
  UpdateBrandColorDto,
  ListAccountsQueryDto,
} from './dto';
import { PermissionGuard } from '@/common/guards';

describe('AccountsController', () => {
  let controller: AccountsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findById: jest.Mock;
    getContracts: jest.Mock;
    getHeadcountHistory: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
    getPocs: jest.Mock;
    createPoc: jest.Mock;
    getScopes: jest.Mock;
    createScope: jest.Mock;
    createContract: jest.Mock;
    updateContract: jest.Mock;
    updateContractStatus: jest.Mock;
    updatePoc: jest.Mock;
    deletePoc: jest.Mock;
    submitHeadcount: jest.Mock;
    updateScope: jest.Mock;
    deleteScope: jest.Mock;
    updateBranding: jest.Mock;
    getActiveContract: jest.Mock;
    getSubAccounts: jest.Mock;
    getAccountHierarchy: jest.Mock;
    checkCompanyCode: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      getContracts: jest.fn(),
      getHeadcountHistory: jest.fn(),
      getActiveContract: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      getPocs: jest.fn(),
      createPoc: jest.fn(),
      getScopes: jest.fn(),
      createScope: jest.fn(),
      createContract: jest.fn(),
      updateContract: jest.fn(),
      updateContractStatus: jest.fn(),
      updatePoc: jest.fn(),
      deletePoc: jest.fn(),
      submitHeadcount: jest.fn(),
      updateScope: jest.fn(),
      deleteScope: jest.fn(),
      updateBranding: jest.fn(),
      getSubAccounts: jest.fn(),
      checkCompanyCode: jest.fn(),
      getAccountHierarchy: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AccountsController],
      providers: [{ provide: AccountsService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AccountsController>(AccountsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateAccountDto = {
        name: 'Test Corp',
        industry: 'technology',
        address: '123 Main St',
        vatStatus: 'vat_registered',
        tin: '123-456-789',
      };
      const actorId = 'actor-uuid';
      // controller.create now receives the full JwtPayload and extracts .sub internally
      const actor = { sub: actorId, email: 'actor@example.com', role: 'Super_Admin' };
      const result = { id: 'account-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actor)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with query DTO', async () => {
      const query = new ListAccountsQueryDto();
      query.page = 1;
      query.limit = 20;
      const result = { data: [], total: 0, page: 1, limit: 20 };
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll(query, undefined)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(query, undefined);
    });
  });

  describe('findOne', () => {
    it('should call service.findById with id', async () => {
      const id = 'account-uuid';
      const result = { id, name: 'Test Corp' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('getContracts', () => {
    it('should call service.getContracts with id', async () => {
      const id = 'account-uuid';
      const result = [{ id: 'contract-uuid' }];
      service.getContracts.mockResolvedValue(result as any);

      expect(await controller.getContracts(id)).toEqual(result);
      expect(service.getContracts).toHaveBeenCalledWith(id);
    });
  });

  describe('getHeadcountHistory', () => {
    it('should call service.getHeadcountHistory with id', async () => {
      const id = 'account-uuid';
      const result = [{ id: 'history-uuid' }];
      service.getHeadcountHistory.mockResolvedValue(result as any);

      expect(await controller.getHeadcountHistory(id)).toEqual(result);
      expect(service.getHeadcountHistory).toHaveBeenCalledWith(id);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'account-uuid';
      const dto: UpdateAccountDto = { name: 'New Name' };
      const actorId = 'actor-uuid';
      const result = { id, name: 'New Name' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'account-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toBeUndefined();
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('getPocs', () => {
    it('should call service.getPocs with id', async () => {
      const id = 'account-uuid';
      const result = [{ id: 'poc-uuid' }];
      service.getPocs.mockResolvedValue(result as any);

      expect(await controller.getPocs(id)).toEqual(result);
      expect(service.getPocs).toHaveBeenCalledWith(id);
    });
  });

  describe('createPoc', () => {
    it('should call service.createPoc with id, dto, and actorId', async () => {
      const id = 'account-uuid';
      const dto: CreateAccountPocDto = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        phone: '1234567890',
        designation: 'HR Manager',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'poc-uuid', ...dto };

      service.createPoc.mockResolvedValue(result as any);

      expect(await controller.createPoc(id, dto, actorId)).toEqual(result);
      expect(service.createPoc).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('getScopes', () => {
    it('should call service.getScopes with accountId and contractId', async () => {
      const id = 'account-uuid';
      const contractId = 'contract-uuid';
      const result = [{ id: 'scope-uuid' }];
      service.getScopes.mockResolvedValue(result as any);

      expect(await controller.getScopes(id, contractId)).toEqual(result);
      expect(service.getScopes).toHaveBeenCalledWith(id, contractId);
    });
  });

  describe('createScope', () => {
    it('should call service.createScope with accountId, contractId, dto, and actorId', async () => {
      const id = 'account-uuid';
      const contractId = 'contract-uuid';
      const dto: CreateProgramScopeDto = {
        serviceCodeId: 'service-code-uuid',
        mode: 'face_to_face',
        sessionsIncludedEmployee: 6,
        serviceType: 'counseling',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'scope-uuid', ...dto };

      service.createScope.mockResolvedValue(result as any);

      expect(await controller.createScope(id, contractId, dto, actorId)).toEqual(result);
      expect(service.createScope).toHaveBeenCalledWith(id, contractId, dto, actorId);
    });
  });

  describe('POST /:id/contracts', () => {
    it('should call service.createContract with dto (including accountId) and actorId', async () => {
      const id = 'account-uuid';
      const dto = {
        contractNumber: 'CON-001',
        startDate: '2025-01-01',
        endDate: '2025-12-31',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'contract-uuid', ...dto };

      service.createContract.mockResolvedValue(result as any);

      expect(await controller.createContract(id, dto as any, actorId)).toEqual(result);
      expect(service.createContract).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: id, ...dto }),
        actorId,
      );
    });
  });

  describe('PATCH /:id/contracts/:contractId', () => {
    it('should call service.updateContract with accountId, contractId, dto, and actorId', async () => {
      const id = 'account-uuid';
      const contractId = 'contract-uuid';
      const dto = { endDate: '2026-12-31' };
      const actorId = 'actor-uuid';
      const result = { id: contractId, endDate: '2026-12-31' };

      service.updateContract.mockResolvedValue(result as any);

      expect(await controller.updateContract(id, contractId, dto as any, actorId)).toEqual(result);
      expect(service.updateContract).toHaveBeenCalledWith(id, contractId, dto, actorId);
    });
  });

  describe('updateContractStatus', () => {
    it('should call service.updateContractStatus with correct args', async () => {
      const accountId = 'account-uuid';
      const contractId = 'contract-uuid';
      const dto: UpdateContractStatusDto = { status: 'active' };
      const actorId = 'actor-uuid';
      const result = { id: contractId, status: 'active' };

      service.updateContractStatus.mockResolvedValue(result as any);

      expect(await controller.updateContractStatus(accountId, contractId, dto, actorId)).toEqual(
        result,
      );
      expect(service.updateContractStatus).toHaveBeenCalledWith(
        accountId,
        contractId,
        'active',
        actorId,
      );
    });
  });

  describe('updatePoc', () => {
    it('should call service.updatePoc with correct args', async () => {
      const accountId = 'account-uuid';
      const pocId = 'poc-uuid';
      const dto: UpdateAccountPocDto = { firstName: 'Jane' };
      const actorId = 'actor-uuid';
      const result = { id: pocId, firstName: 'Jane' };

      service.updatePoc.mockResolvedValue(result as any);

      expect(await controller.updatePoc(accountId, pocId, dto, actorId)).toEqual(result);
      expect(service.updatePoc).toHaveBeenCalledWith(accountId, pocId, dto, actorId);
    });
  });

  describe('deletePoc', () => {
    it('should call service.deletePoc with correct args', async () => {
      const accountId = 'account-uuid';
      const pocId = 'poc-uuid';
      const actorId = 'actor-uuid';

      service.deletePoc.mockResolvedValue(undefined);

      expect(await controller.deletePoc(accountId, pocId, actorId)).toBeUndefined();
      expect(service.deletePoc).toHaveBeenCalledWith(accountId, pocId, actorId);
    });
  });

  describe('submitHeadcount', () => {
    it('should call service.submitHeadcount with correct args', async () => {
      const accountId = 'account-uuid';
      const contractId = 'contract-uuid';
      const dto: SubmitHeadcountDto = { headcount: 150, effectiveDate: '2025-03-01' };
      const actorId = 'actor-uuid';
      const result = { id: 'hc-uuid', accountId, contractId, headcount: 150 };

      service.submitHeadcount.mockResolvedValue(result as any);

      expect(await controller.submitHeadcount(accountId, contractId, dto, actorId)).toEqual(result);
      expect(service.submitHeadcount).toHaveBeenCalledWith(accountId, contractId, dto, actorId);
    });
  });

  describe('updateScope', () => {
    it('should call service.updateScope with correct args', async () => {
      const accountId = 'account-uuid';
      const contractId = 'contract-uuid';
      const scopeId = 'scope-uuid';
      const dto: UpdateProgramScopeDto = { sessionsIncludedEmployee: 10 };
      const actorId = 'actor-uuid';
      const result = { id: scopeId, sessionsIncludedEmployee: 10 };

      service.updateScope.mockResolvedValue(result as any);

      expect(await controller.updateScope(accountId, contractId, scopeId, dto, actorId)).toEqual(
        result,
      );
      expect(service.updateScope).toHaveBeenCalledWith(
        accountId,
        contractId,
        scopeId,
        dto,
        actorId,
      );
    });
  });

  describe('deleteScope', () => {
    it('should call service.deleteScope with correct args', async () => {
      const accountId = 'account-uuid';
      const contractId = 'contract-uuid';
      const scopeId = 'scope-uuid';
      const actorId = 'actor-uuid';

      service.deleteScope.mockResolvedValue(undefined);

      expect(await controller.deleteScope(accountId, contractId, scopeId, actorId)).toBeUndefined();
      expect(service.deleteScope).toHaveBeenCalledWith(accountId, contractId, scopeId, actorId);
    });
  });

  describe('updateBrandColor', () => {
    it('should call service.updateBranding with brandColor field', async () => {
      const accountId = 'account-uuid';
      const dto: UpdateBrandColorDto = { brandColor: '#12722E' };
      const actorId = 'actor-uuid';
      const result = { id: accountId, brandColor: '#12722E' };

      service.updateBranding.mockResolvedValue(result as any);

      expect(await controller.updateBrandColor(accountId, dto, actorId)).toEqual(result);
      expect(service.updateBranding).toHaveBeenCalledWith(
        accountId,
        'brandColor',
        '#12722E',
        actorId,
      );
    });
  });

  describe('getSubAccounts', () => {
    it('should call service.getSubAccounts with id', async () => {
      const id = 'acc-id';
      service.getSubAccounts.mockResolvedValue([]);

      expect(await controller.getSubAccounts(id)).toEqual([]);
      expect(service.getSubAccounts).toHaveBeenCalledWith(id);
    });
  });

  describe('getAccountHierarchy', () => {
    it('should call service.getAccountHierarchy with id', async () => {
      const id = 'acc-id';
      const result = { account: {}, parentAccount: null, subAccounts: [] };
      service.getAccountHierarchy.mockResolvedValue(result as any);

      expect(await controller.getAccountHierarchy(id)).toEqual(result);
      expect(service.getAccountHierarchy).toHaveBeenCalledWith(id);
    });
  });

  describe('checkCompanyCode', () => {
    it('should return available: true when code is free', async () => {
      service.checkCompanyCode.mockResolvedValue({ available: true });

      const result = await controller.checkCompanyCode('ACME-001');

      expect(result).toEqual({ available: true });
      expect(service.checkCompanyCode).toHaveBeenCalledWith('ACME-001', undefined);
    });

    it('should return available: false with account name when code is taken', async () => {
      service.checkCompanyCode.mockResolvedValue({
        available: false,
        existingAccountName: 'Existing Corp',
      });

      const result = await controller.checkCompanyCode('ACME-001');

      expect(result).toEqual({ available: false, existingAccountName: 'Existing Corp' });
    });

    it('should pass excludeId when provided', async () => {
      service.checkCompanyCode.mockResolvedValue({ available: true });

      await controller.checkCompanyCode('ACME-001', 'exclude-id');

      expect(service.checkCompanyCode).toHaveBeenCalledWith('ACME-001', 'exclude-id');
    });

    it('should throw BadRequestException when code is empty', async () => {
      await expect(controller.checkCompanyCode('')).rejects.toThrow();
    });

    it('should throw BadRequestException when code is too short', async () => {
      await expect(controller.checkCompanyCode('A')).rejects.toThrow();
    });
  });
});
