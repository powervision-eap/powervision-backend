import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Case, CaseNote } from '@/database/entities';
import { CreateCaseDto, UpdateCaseDto, CreateCaseNoteDto, UpdateCaseNoteDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class CasesService {
  constructor(
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(CaseNote)
    private readonly caseNoteRepository: Repository<CaseNote>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Generate auto-incrementing case number
   * Format: CASE-YYYYMMDD-XXXX
   */
  private async generateCaseNumber(): Promise<string> {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');

    // Find highest case number for today
    const latestCase = await this.caseRepository
      .createQueryBuilder('case')
      .where('case.case_number LIKE :pattern', { pattern: `CASE-${dateStr}-%` })
      .orderBy('case.case_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (latestCase && latestCase.caseNumber) {
      const lastSequence = parseInt(latestCase.caseNumber.split('-')[2], 10);
      sequence = lastSequence + 1;
    }

    return `CASE-${dateStr}-${sequence.toString().padStart(4, '0')}`;
  }

  async create(dto: CreateCaseDto, actorId: string): Promise<Case> {
    const caseNumber = await this.generateCaseNumber();

    const caseEntity = this.caseRepository.create({
      employeeId: dto.employeeId,
      accountId: dto.accountId,
      problemCategoryId: dto.problemCategoryId || null,
      providerId: dto.providerId || null,
      status: dto.status || 'open',
      priority: dto.priority || 'normal',
      notes: dto.description || dto.summary || dto.notes || null,
      caseNumber,
      createdBy: actorId,
    });

    const saved = await this.caseRepository.save(caseEntity);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'case',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<Case>> {
    const [data, total] = await this.caseRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<Case> {
    const caseEntity = await this.caseRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!caseEntity) {
      throw new NotFoundException(`Case ${id} not found`);
    }

    return caseEntity;
  }

  async findByAccountId(
    accountId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<Case>> {
    const [data, total] = await this.caseRepository.findAndCount({
      where: { accountId, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findByEmployeeId(
    employeeId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<Case>> {
    const [data, total] = await this.caseRepository.findAndCount({
      where: { employeeId, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateCaseDto, actorId: string): Promise<Case> {
    const caseEntity = await this.findById(id);

    Object.assign(caseEntity, dto, { updatedBy: actorId });
    const updated = await this.caseRepository.save(caseEntity);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'case',
      entityId: id,
      actorId,
      oldValue: caseEntity,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const caseEntity = await this.findById(id);
    await this.caseRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'case',
      entityId: id,
      actorId,
      oldValue: caseEntity,
    });
  }

  // --- Case Notes ---

  async getNotes(caseId: string): Promise<CaseNote[]> {
    await this.findById(caseId);
    return this.caseNoteRepository.find({
      where: { caseId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async addNote(
    caseId: string,
    providerId: string,
    dto: CreateCaseNoteDto,
    actorId: string,
  ): Promise<CaseNote> {
    await this.findById(caseId);

    const note = this.caseNoteRepository.create({
      caseId,
      providerId,
      content: dto.content,
      createdBy: actorId,
    });

    const saved = await this.caseNoteRepository.save(note);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'case_note',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async updateNote(
    caseId: string,
    noteId: string,
    providerId: string,
    dto: UpdateCaseNoteDto,
    actorId: string,
  ): Promise<CaseNote> {
    const note = await this.caseNoteRepository.findOne({
      where: { id: noteId, caseId, deletedAt: IsNull() },
    });

    if (!note) {
      throw new NotFoundException(`Case note ${noteId} not found`);
    }

    // Enforce: only the note's author can edit
    if (note.providerId !== providerId) {
      throw new ForbiddenException('You can only edit your own notes');
    }

    note.content = dto.content;
    note.isEdited = true;
    note.editedAt = new Date();
    note.updatedBy = actorId;

    const updated = await this.caseNoteRepository.save(note);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'case_note',
      entityId: noteId,
      actorId,
      newValue: updated,
    });

    return updated;
  }
}
