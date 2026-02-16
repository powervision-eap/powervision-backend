import { Test, TestingModule } from '@nestjs/testing';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';
import { CreateCaseDto, UpdateCaseDto, CreateCaseNoteDto, UpdateCaseNoteDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';
import { Case } from '@/database/entities';

describe('CasesController', () => {
  let controller: CasesController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findByAccountId: jest.Mock;
    findByEmployeeId: jest.Mock;
    findById: jest.Mock;
    getNotes: jest.Mock;
    addNote: jest.Mock;
    updateNote: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findByAccountId: jest.fn(),
      findByEmployeeId: jest.fn(),
      findById: jest.fn(),
      getNotes: jest.fn(),
      addNote: jest.fn(),
      updateNote: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CasesController],
      providers: [{ provide: CasesService, useValue: service }],
    }).compile();

    controller = module.get<CasesController>(CasesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateCaseDto = {
        employeeId: 'employee-uuid',
        accountId: 'account-uuid',
        problemCategoryId: 'category-uuid',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'case-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with pagination', async () => {
      const result = new PaginatedResponseDto<Case>([], 0, 1, 20);
      service.findAll.mockResolvedValue(result);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('findByAccount', () => {
    it('should call service.findByAccountId with accountId and pagination', async () => {
      const accountId = 'account-uuid';
      const result = new PaginatedResponseDto<Case>([], 0, 1, 20);
      service.findByAccountId.mockResolvedValue(result);

      expect(await controller.findByAccount(accountId)).toEqual(result);
      expect(service.findByAccountId).toHaveBeenCalledWith(accountId, 1, 20);
    });
  });

  describe('findByEmployee', () => {
    it('should call service.findByEmployeeId with employeeId and pagination', async () => {
      const employeeId = 'employee-uuid';
      const result = new PaginatedResponseDto<Case>([], 0, 1, 20);
      service.findByEmployeeId.mockResolvedValue(result);

      expect(await controller.findByEmployee(employeeId)).toEqual(result);
      expect(service.findByEmployeeId).toHaveBeenCalledWith(employeeId, 1, 20);
    });
  });

  describe('findById', () => {
    it('should call service.findById with id', async () => {
      const id = 'case-uuid';
      const result = { id, caseType: 'counseling' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findById(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('getNotes', () => {
    it('should call service.getNotes with id', async () => {
      const id = 'case-uuid';
      const result = [{ id: 'note-uuid', content: 'Test note' }];
      service.getNotes.mockResolvedValue(result as any);

      expect(await controller.getNotes(id)).toEqual(result);
      expect(service.getNotes).toHaveBeenCalledWith(id);
    });
  });

  describe('addNote', () => {
    it('should call service.addNote with caseId, providerId, dto, and actorId', async () => {
      const id = 'case-uuid';
      const dto: CreateCaseNoteDto = { content: 'Test note' };
      const actorId = 'actor-uuid';
      const user = { sub: actorId, providerId: 'provider-uuid' };
      const result = { id: 'note-uuid', ...dto };

      service.addNote.mockResolvedValue(result as any);

      expect(await controller.addNote(id, dto, actorId, user)).toEqual(result);
      expect(service.addNote).toHaveBeenCalledWith(id, 'provider-uuid', dto, actorId);
    });

    it('should use actorId as providerId when user.providerId is not available', async () => {
      const id = 'case-uuid';
      const dto: CreateCaseNoteDto = { content: 'Test note' };
      const actorId = 'actor-uuid';
      const user = { sub: actorId };
      const result = { id: 'note-uuid', ...dto };

      service.addNote.mockResolvedValue(result as any);

      expect(await controller.addNote(id, dto, actorId, user)).toEqual(result);
      expect(service.addNote).toHaveBeenCalledWith(id, actorId, dto, actorId);
    });
  });

  describe('updateNote', () => {
    it('should call service.updateNote with caseId, noteId, providerId, dto, and actorId', async () => {
      const id = 'case-uuid';
      const noteId = 'note-uuid';
      const dto: UpdateCaseNoteDto = { content: 'Updated note' };
      const actorId = 'actor-uuid';
      const user = { sub: actorId, providerId: 'provider-uuid' };
      const result = { id: noteId, ...dto };

      service.updateNote.mockResolvedValue(result as any);

      expect(await controller.updateNote(id, noteId, dto, actorId, user)).toEqual(result);
      expect(service.updateNote).toHaveBeenCalledWith(id, noteId, 'provider-uuid', dto, actorId);
    });

    it('should use actorId as providerId when user.providerId is not available', async () => {
      const id = 'case-uuid';
      const noteId = 'note-uuid';
      const dto: UpdateCaseNoteDto = { content: 'Updated note' };
      const actorId = 'actor-uuid';
      const user = { sub: actorId };
      const result = { id: noteId, ...dto };

      service.updateNote.mockResolvedValue(result as any);

      expect(await controller.updateNote(id, noteId, dto, actorId, user)).toEqual(result);
      expect(service.updateNote).toHaveBeenCalledWith(id, noteId, actorId, dto, actorId);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'case-uuid';
      const dto: UpdateCaseDto = { status: 'closed' };
      const actorId = 'actor-uuid';
      const result = { id, status: 'closed' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'case-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toEqual({
        message: 'Case deleted successfully',
      });
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });
});
