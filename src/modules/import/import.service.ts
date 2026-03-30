import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Repository } from 'typeorm';
import { Queue } from 'bullmq';
import { ImportJob, ImportJobError } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';

@Injectable()
export class ImportService {
  constructor(
    @InjectRepository(ImportJob)
    private readonly importJobRepository: Repository<ImportJob>,
    @InjectQueue('import')
    private readonly importQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async createJob(
    accountId: string,
    type: string,
    fileName: string,
    fileUrl: string | null,
    totalRows: number,
    actorId: string,
    companyCode?: string | null,
  ): Promise<ImportJob> {
    const job = this.importJobRepository.create({
      accountId,
      type,
      fileName,
      fileUrl,
      totalRows,
      createdBy: actorId,
    });
    const saved = await this.importJobRepository.save(job);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'import_job',
      entityId: saved.id,
      actorId,
      newValue: { accountId, type, fileName, totalRows },
    });

    // Queue for background processing
    await this.importQueue.add('process-import', {
      importJobId: saved.id,
      accountId,
      type,
      fileUrl,
      companyCode: companyCode ?? null,
    });

    return saved;
  }

  async findById(id: string): Promise<ImportJob> {
    const job = await this.importJobRepository.findOne({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Import job ${id} not found`);
    }
    return job;
  }

  async findAll(): Promise<ImportJob[]> {
    return this.importJobRepository.find({
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async findByAccount(accountId: string): Promise<ImportJob[]> {
    return this.importJobRepository.find({
      where: { accountId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async updateProgress(
    id: string,
    processedRows: number,
    successCount: number,
    errorCount: number,
    errors?: ImportJobError[],
  ): Promise<void> {
    await this.importJobRepository.update(id, {
      processedRows,
      successCount,
      errorCount,
      errors: errors || null,
      status: 'processing',
      startedAt: new Date(),
    });
  }

  async complete(id: string): Promise<void> {
    await this.importJobRepository.update(id, {
      status: 'completed',
      completedAt: new Date(),
    });
    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'import_job',
      entityId: id,
      actorId: SYSTEM_ACTOR_ID,
      newValue: { status: 'completed' },
    });
  }

  async fail(id: string, errors: ImportJobError[]): Promise<void> {
    await this.importJobRepository.update(id, {
      status: 'failed',
      errors,
      completedAt: new Date(),
    });
    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'import_job',
      entityId: id,
      actorId: SYSTEM_ACTOR_ID,
      newValue: { status: 'failed', errorCount: errors.length },
    });
  }
}
