import { Test, TestingModule } from '@nestjs/testing';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto, UpdateEmployeeDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';
import { Employee } from '@/database/entities';
import { PermissionGuard } from '@/common/guards';

describe('EmployeesController', () => {
  let controller: EmployeesController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findPending: jest.Mock;
    findByAccountId: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
    approve: jest.Mock;
    softDelete: jest.Mock;
    getCountsByAccount: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findPending: jest.fn(),
      findByAccountId: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      approve: jest.fn(),
      softDelete: jest.fn(),
      getCountsByAccount: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [EmployeesController],
      providers: [{ provide: EmployeesService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<EmployeesController>(EmployeesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateEmployeeDto = {
        accountId: 'account-uuid',
        employeeNumber: 'EMP001',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'employee-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with pagination defaults', async () => {
      const result = new PaginatedResponseDto<Employee>([], 0, 1, 20);
      service.findAll.mockResolvedValue(result);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });

    it('should call service.findAll with provided pagination', async () => {
      const result = new PaginatedResponseDto<Employee>([], 0, 2, 50);
      service.findAll.mockResolvedValue(result);

      expect(await controller.findAll(2, 50)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(2, 50);
    });
  });

  describe('findPending', () => {
    it('should call service.findPending with pagination', async () => {
      const result = new PaginatedResponseDto<Employee>([], 0, 1, 20);
      service.findPending.mockResolvedValue(result);

      expect(await controller.findPending()).toEqual(result);
      expect(service.findPending).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('findByAccount', () => {
    it('should call service.findByAccountId with accountId and pagination', async () => {
      const accountId = 'account-uuid';
      const result = new PaginatedResponseDto<Employee>([], 0, 1, 20);
      service.findByAccountId.mockResolvedValue(result);

      expect(await controller.findByAccount(accountId)).toEqual(result);
      expect(service.findByAccountId).toHaveBeenCalledWith(accountId, 1, 20);
    });
  });

  describe('findById', () => {
    it('should call service.findById with id', async () => {
      const id = 'employee-uuid';
      const result = { id, firstName: 'John' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findById(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'employee-uuid';
      const dto: UpdateEmployeeDto = { firstName: 'Jane' };
      const actorId = 'actor-uuid';
      const result = { id, firstName: 'Jane' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('approve', () => {
    it('should call service.approve with id and actorId', async () => {
      const id = 'employee-uuid';
      const actorId = 'actor-uuid';
      const result = { id, isApproved: true };

      service.approve.mockResolvedValue(result as any);

      expect(await controller.approve(id, actorId)).toEqual(result);
      expect(service.approve).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('getCountsByAccount', () => {
    it('should call service.getCountsByAccount with accountId and return result', async () => {
      const accountId = 'account-uuid';
      const result = { active: 10, separated: 3, inactive: 1, pending: 2, total: 16 };
      service.getCountsByAccount.mockResolvedValue(result);

      expect(await controller.getCountsByAccount(accountId)).toEqual(result);
      expect(service.getCountsByAccount).toHaveBeenCalledWith(accountId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'employee-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toEqual({
        message: 'Employee deleted successfully',
      });
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });
});
