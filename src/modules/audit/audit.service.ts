import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { AuditLog } from '@/database/entities';
import { CreateAuditLogDto, AuditQueryDto, AuditSortDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';

/**
 * Audit Service - Manages audit log creation and retrieval
 * Single Responsibility: Audit logging only
 *
 * Used by all services to log data mutations for SOC 2 compliance
 */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  private static readonly SENSITIVE_FIELDS = [
    'passwordHash',
    'refreshToken',
    'password',
    'resetToken',
    'otpSecret',
  ];

  private stripSensitive(obj: unknown): unknown {
    if (!obj || typeof obj !== 'object') return obj;
    const cleaned = { ...(obj as Record<string, unknown>) };
    for (const field of AuditService.SENSITIVE_FIELDS) {
      if (field in cleaned) cleaned[field] = '[REDACTED]';
    }
    return cleaned;
  }

  /**
   * Log an audit entry (create, update, delete, view)
   * This is called by all services after mutations
   */
  async log(dto: CreateAuditLogDto): Promise<AuditLog> {
    const auditLog = this.auditRepository.create({
      ...dto,
      oldValue: dto.oldValue ? JSON.stringify(this.stripSensitive(dto.oldValue)) : null,
      newValue: dto.newValue ? JSON.stringify(this.stripSensitive(dto.newValue)) : null,
    });

    return this.auditRepository.save(auditLog);
  }

  /**
   * Find all audit logs with pagination and filtering
   * Admin/super_admin only
   */
  async findAll(query: AuditQueryDto, sort: AuditSortDto): Promise<PaginatedResponseDto<AuditLog>> {
    const { page = 1, limit = 20, action, entityType, entityId, actorId } = query;
    const { sortBy = 'createdAt', sortOrder = 'DESC' } = sort;

    const where: FindOptionsWhere<AuditLog> = {};
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (actorId) where.actorId = actorId;

    const [data, total] = await this.auditRepository.findAndCount({
      where,
      order: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }
}
