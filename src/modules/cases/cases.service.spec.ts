import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { CasesService } from './cases.service';
import { Case, CaseNote } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createCase } from '../../../test/utils/fixtures';
import { CreateCaseDto, UpdateCaseDto, CreateCaseNoteDto, UpdateCaseNoteDto } from './dto';
import { IsNull } from 'typeorm';

describe('CasesService', () => {
  let service: CasesService;
  let caseRepository: ReturnType<typeof createMockRepository>;
  let caseNoteRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockActorId = 'actor-uuid';

  beforeEach(async () => {
    caseRepository = createMockRepository();
    caseNoteRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CasesService,
        {
          provide: getRepositoryToken(Case),
          useValue: caseRepository,
        },
        {
          provide: getRepositoryToken(CaseNote),
          useValue: caseNoteRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<CasesService>(CasesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a case with auto-generated case number', async () => {
      const dto: CreateCaseDto = {
        employeeId: 'employee-uuid',
        accountId: 'account-uuid',
        problemCategoryId: 'category-uuid',
        status: 'open',
        priority: 'normal',
      };

      const mockCase = createCase({
        ...dto,
        caseNumber: 'CASE-20250101-0001',
        createdBy: mockActorId,
      });

      // Mock query builder for generateCaseNumber
      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      caseRepository.save.mockResolvedValue(mockCase);

      const result = await service.create(dto, mockActorId);

      expect(caseRepository.createQueryBuilder).toHaveBeenCalledWith('case');
      expect(mockQueryBuilder.where).toHaveBeenCalled();
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('case.case_number', 'DESC');
      expect(caseRepository.create).toHaveBeenCalled();
      expect(caseRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'case',
        entityId: mockCase.id,
        actorId: mockActorId,
        newValue: mockCase,
      });
      expect(result).toEqual(mockCase);
    });

    it('should generate incremented case number for same day', async () => {
      const dto: CreateCaseDto = {
        employeeId: 'employee-uuid',
        accountId: 'account-uuid',
        problemCategoryId: 'category-uuid',
        status: 'open',
        priority: 'normal',
      };

      const existingCase = createCase({
        caseNumber: 'CASE-20250101-0005',
      });

      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(existingCase),
      };
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      const mockCase = createCase({
        ...dto,
        caseNumber: 'CASE-20250101-0006',
        createdBy: mockActorId,
      });

      caseRepository.save.mockResolvedValue(mockCase);

      const result = await service.create(dto, mockActorId);

      expect(result.caseNumber).toMatch(/CASE-\d{8}-\d{4}/);
      expect(caseRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should include createdBy in the saved case', async () => {
      const dto: CreateCaseDto = {
        employeeId: 'employee-uuid',
        accountId: 'account-uuid',
        problemCategoryId: 'category-uuid',
        status: 'open',
        priority: 'normal',
      };

      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      const mockCase = createCase({ ...dto, createdBy: mockActorId });
      caseRepository.save.mockResolvedValue(mockCase);

      await service.create(dto, mockActorId);

      const createArg = caseRepository.create.mock.calls[0][0];
      expect(createArg.createdBy).toBe(mockActorId);
    });
  });

  describe('findAll', () => {
    it('should return paginated cases', async () => {
      const mockCases = [createCase({ id: 'case-1' }), createCase({ id: 'case-2' })];

      caseRepository.findAndCount.mockResolvedValue([mockCases, 2]);

      const result = await service.findAll(1, 20);

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toEqual(mockCases);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should handle pagination correctly for page 2', async () => {
      const mockCases = [createCase({ id: 'case-3' })];
      caseRepository.findAndCount.mockResolvedValue([mockCases, 21]);

      const result = await service.findAll(2, 20);

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 20,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(2);
    });

    it('should exclude soft-deleted cases', async () => {
      caseRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll();

      expect(caseRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: IsNull() },
        }),
      );
    });
  });

  describe('findById', () => {
    it('should return a case by id', async () => {
      const mockCase = createCase({ id: 'case-1' });
      caseRepository.findOne.mockResolvedValue(mockCase);

      const result = await service.findById('case-1');

      expect(caseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'case-1', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockCase);
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('nonexistent-id')).rejects.toThrow(NotFoundException);
      await expect(service.findById('nonexistent-id')).rejects.toThrow(
        'Case nonexistent-id not found',
      );
    });

    it('should exclude soft-deleted cases', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('deleted-case-id')).rejects.toThrow(NotFoundException);
      expect(caseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'deleted-case-id', deletedAt: IsNull() },
      });
    });
  });

  describe('findByAccountId', () => {
    it('should return paginated cases for an account', async () => {
      const mockCases = [
        createCase({ id: 'case-1', accountId: 'account-1' }),
        createCase({ id: 'case-2', accountId: 'account-1' }),
      ];

      caseRepository.findAndCount.mockResolvedValue([mockCases, 2]);

      const result = await service.findByAccountId('account-1', 1, 20);

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { accountId: 'account-1', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toEqual(mockCases);
      expect(result.meta.total).toBe(2);
    });

    it('should handle empty results', async () => {
      caseRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findByAccountId('account-with-no-cases');

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('findByEmployeeId', () => {
    it('should return paginated cases for an employee', async () => {
      const mockCases = [
        createCase({ id: 'case-1', employeeId: 'employee-1' }),
        createCase({ id: 'case-2', employeeId: 'employee-1' }),
      ];

      caseRepository.findAndCount.mockResolvedValue([mockCases, 2]);

      const result = await service.findByEmployeeId('employee-1', 1, 20);

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { employeeId: 'employee-1', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toEqual(mockCases);
      expect(result.meta.total).toBe(2);
    });

    it('should use default page and limit when not provided', async () => {
      caseRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findByEmployeeId('employee-1');

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { employeeId: 'employee-1', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should handle pagination for employee cases', async () => {
      const mockCases = [createCase({ employeeId: 'employee-1' })];
      caseRepository.findAndCount.mockResolvedValue([mockCases, 15]);

      const result = await service.findByEmployeeId('employee-1', 2, 10);

      expect(caseRepository.findAndCount).toHaveBeenCalledWith({
        where: { employeeId: 'employee-1', deletedAt: IsNull() },
        skip: 10,
        take: 10,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(2);
      expect(result.meta.limit).toBe(10);
    });
  });

  describe('update', () => {
    it('should update a case', async () => {
      const existingCase = createCase({ id: 'case-1', priority: 'medium' });
      const dto: UpdateCaseDto = { priority: 'high' };

      caseRepository.findOne.mockResolvedValue(existingCase);

      const updatedCase = { ...existingCase, ...dto, updatedBy: mockActorId };
      caseRepository.save.mockResolvedValue(updatedCase);

      const result = await service.update('case-1', dto, mockActorId);

      expect(caseRepository.findOne).toHaveBeenCalled();
      expect(caseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 'high',
          updatedBy: mockActorId,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'case',
        entityId: 'case-1',
        actorId: mockActorId,
        oldValue: existingCase,
        newValue: updatedCase,
      });
      expect(result).toEqual(updatedCase);
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      const dto: UpdateCaseDto = { priority: 'high' };

      await expect(service.update('nonexistent-id', dto, mockActorId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should update only provided fields', async () => {
      const existingCase = createCase({
        id: 'case-1',
        status: 'open',
        priority: 'normal',
      });
      const dto: UpdateCaseDto = { status: 'in_progress' };

      caseRepository.findOne.mockResolvedValue(existingCase);
      caseRepository.save.mockResolvedValue({ ...existingCase, ...dto });

      await service.update('case-1', dto, mockActorId);

      const savedEntity = caseRepository.save.mock.calls[0][0];
      expect(savedEntity.status).toBe('in_progress');
      expect(savedEntity.priority).toBe('normal'); // unchanged
    });
  });

  describe('softDelete', () => {
    it('should soft delete a case', async () => {
      const mockCase = createCase({ id: 'case-1' });
      caseRepository.findOne.mockResolvedValue(mockCase);
      caseRepository.softDelete.mockResolvedValue({ affected: 1 });

      await service.softDelete('case-1', mockActorId);

      expect(caseRepository.findOne).toHaveBeenCalled();
      expect(caseRepository.softDelete).toHaveBeenCalledWith('case-1');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'case',
        entityId: 'case-1',
        actorId: mockActorId,
        oldValue: mockCase,
      });
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('nonexistent-id', mockActorId)).rejects.toThrow(
        NotFoundException,
      );
      expect(caseRepository.softDelete).not.toHaveBeenCalled();
    });
  });

  describe('getNotes', () => {
    it('should return notes for a case', async () => {
      const mockCase = createCase({ id: 'case-1' });
      const mockNotes = [
        { id: 'note-1', caseId: 'case-1', content: 'Note 1', deletedAt: null },
        { id: 'note-2', caseId: 'case-1', content: 'Note 2', deletedAt: null },
      ];

      caseRepository.findOne.mockResolvedValue(mockCase);
      caseNoteRepository.find.mockResolvedValue(mockNotes);

      const result = await service.getNotes('case-1');

      expect(caseRepository.findOne).toHaveBeenCalled();
      expect(caseNoteRepository.find).toHaveBeenCalledWith({
        where: { caseId: 'case-1', deletedAt: IsNull() },
        order: { createdAt: 'DESC' },
      });
      expect(result).toEqual(mockNotes);
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.getNotes('nonexistent-id')).rejects.toThrow(NotFoundException);
      expect(caseNoteRepository.find).not.toHaveBeenCalled();
    });

    it('should return empty array if no notes exist', async () => {
      const mockCase = createCase({ id: 'case-1' });
      caseRepository.findOne.mockResolvedValue(mockCase);
      caseNoteRepository.find.mockResolvedValue([]);

      const result = await service.getNotes('case-1');

      expect(result).toEqual([]);
    });
  });

  describe('addNote', () => {
    it('should add a note to a case', async () => {
      const mockCase = createCase({ id: 'case-1' });
      const dto: CreateCaseNoteDto = { content: 'Test note content' };
      const providerId = 'provider-uuid';

      const mockNote = {
        id: 'note-1',
        caseId: 'case-1',
        providerId,
        content: dto.content,
        createdBy: mockActorId,
      };

      caseRepository.findOne.mockResolvedValue(mockCase);
      caseNoteRepository.save.mockResolvedValue(mockNote);

      const result = await service.addNote('case-1', providerId, dto, mockActorId);

      expect(caseRepository.findOne).toHaveBeenCalled();
      expect(caseNoteRepository.create).toHaveBeenCalledWith({
        caseId: 'case-1',
        providerId,
        content: dto.content,
        createdBy: mockActorId,
      });
      expect(caseNoteRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'case_note',
        entityId: mockNote.id,
        actorId: mockActorId,
        newValue: mockNote,
      });
      expect(result).toEqual(mockNote);
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepository.findOne.mockResolvedValue(null);
      const dto: CreateCaseNoteDto = { content: 'Test note' };

      await expect(
        service.addNote('nonexistent-id', 'provider-uuid', dto, mockActorId),
      ).rejects.toThrow(NotFoundException);
      expect(caseNoteRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateNote', () => {
    it('should update a note', async () => {
      const providerId = 'provider-uuid';
      const existingNote = {
        id: 'note-1',
        caseId: 'case-1',
        providerId,
        content: 'Old content',
        isEdited: false,
        editedAt: null,
        deletedAt: null,
      };

      const dto: UpdateCaseNoteDto = { content: 'Updated content' };

      caseNoteRepository.findOne.mockResolvedValue(existingNote);

      const updatedNote = {
        ...existingNote,
        content: dto.content,
        isEdited: true,
        editedAt: expect.any(Date),
        updatedBy: mockActorId,
      };

      caseNoteRepository.save.mockResolvedValue(updatedNote);

      const result = await service.updateNote('case-1', 'note-1', providerId, dto, mockActorId);

      expect(caseNoteRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'note-1', caseId: 'case-1', deletedAt: IsNull() },
      });
      expect(caseNoteRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'case_note',
        entityId: 'note-1',
        actorId: mockActorId,
        newValue: updatedNote,
      });
      expect(result.content).toBe(dto.content);
      expect(result.isEdited).toBe(true);
    });

    it('should throw NotFoundException if note not found', async () => {
      caseNoteRepository.findOne.mockResolvedValue(null);
      const dto: UpdateCaseNoteDto = { content: 'Updated content' };

      await expect(
        service.updateNote('case-1', 'nonexistent-id', 'provider-uuid', dto, mockActorId),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.updateNote('case-1', 'nonexistent-id', 'provider-uuid', dto, mockActorId),
      ).rejects.toThrow('Case note nonexistent-id not found');
    });

    it('should throw ForbiddenException if provider is not the author', async () => {
      const existingNote = {
        id: 'note-1',
        caseId: 'case-1',
        providerId: 'original-provider-uuid',
        content: 'Old content',
        deletedAt: null,
      };

      caseNoteRepository.findOne.mockResolvedValue(existingNote);

      const dto: UpdateCaseNoteDto = { content: 'Updated content' };

      await expect(
        service.updateNote('case-1', 'note-1', 'different-provider-uuid', dto, mockActorId),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.updateNote('case-1', 'note-1', 'different-provider-uuid', dto, mockActorId),
      ).rejects.toThrow('You can only edit your own notes');
      expect(caseNoteRepository.save).not.toHaveBeenCalled();
    });

    it('should set editedAt timestamp when updating', async () => {
      const providerId = 'provider-uuid';
      const existingNote = {
        id: 'note-1',
        caseId: 'case-1',
        providerId,
        content: 'Old content',
        isEdited: false,
        editedAt: null,
        deletedAt: null,
      };

      caseNoteRepository.findOne.mockResolvedValue(existingNote);
      caseNoteRepository.save.mockResolvedValue(existingNote);

      const dto: UpdateCaseNoteDto = { content: 'Updated content' };

      await service.updateNote('case-1', 'note-1', providerId, dto, mockActorId);

      const savedNote = caseNoteRepository.save.mock.calls[0][0];
      expect(savedNote.editedAt).toBeInstanceOf(Date);
      expect(savedNote.isEdited).toBe(true);
      expect(savedNote.updatedBy).toBe(mockActorId);
    });
  });
});
