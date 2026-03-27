import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between, EntityManager } from 'typeorm';
import { ClsService } from 'nestjs-cls';
import { AuditLog, User } from '@/database/entities';
import { CreateAuditLogDto, AuditQueryDto, AuditSortDto, AuditLogResponseDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';
import { AppClsStore } from '@/common/cls';

/**
 * Audit Service - Manages audit log creation and retrieval
 * Single Responsibility: Audit logging only
 *
 * Used by all services to log data mutations for SOC 2 compliance
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly cls: ClsService<AppClsStore>,
  ) {}

  private static readonly SENSITIVE_FIELDS = [
    'password',
    'passwordHash',
    'password_hash',
    'token',
    'authToken',
    'accessToken',
    'refreshToken',
    'sessionToken',
    'resetToken',
    'apiKey',
    'api_key',
    'secret',
    'privateKey',
    'private_key',
    'otpSecret',
    'otp_secret',
    'mfaSecret',
    'mfa_secret',
    'backupCodes',
    'backup_codes',
    'recoveryCodes',
  ];

  // Pre-compute lowercase field set for O(1) lookups
  private static readonly SENSITIVE_FIELDS_LOWER = new Set(
    AuditService.SENSITIVE_FIELDS.map((f) => f.toLowerCase()),
  );

  /**
   * Recursively strip sensitive fields from objects and arrays
   * Supports nested objects and arrays for comprehensive redaction
   */
  private stripSensitive(obj: unknown): unknown {
    if (!obj) return obj;

    // Handle arrays
    if (Array.isArray(obj)) {
      return obj.map((item) => this.stripSensitive(item));
    }

    // Handle objects
    if (typeof obj !== 'object') return obj;

    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      // Iterate the Set directly — avoids Array.from() allocation on every key
      let isSensitive = false;
      for (const field of AuditService.SENSITIVE_FIELDS_LOWER) {
        if (lowerKey.includes(field)) {
          isSensitive = true;
          break;
        }
      }

      if (isSensitive) {
        cleaned[key] = '[REDACTED]';
      } else if (typeof value === 'object' && value !== null) {
        cleaned[key] = this.stripSensitive(value); // Recursive for nested objects
      } else {
        cleaned[key] = value;
      }
    }
    return cleaned;
  }

  /**
   * Log an audit entry (create, update, delete, view)
   * This is called by all services after mutations
   *
   * Non-blocking: Failures are logged but don't throw to prevent breaking primary operations
   */
  async log(dto: CreateAuditLogDto): Promise<void> {
    try {
      // Use explicit dto values first; fall back to CLS context (captured by RequestContextInterceptor).
      // This means auth/mobile-auth callers that pass IP/UA explicitly still take priority.
      // CRUD service callers (users, roles, profile, sessions) benefit from the CLS fallback.
      const ipAddress = dto.ipAddress ?? this.cls.get('ipAddress');
      const userAgent = dto.userAgent ?? this.cls.get('userAgent');

      const auditLog = this.auditRepository.create({
        ...dto,
        ipAddress,
        userAgent,
        oldValue: dto.oldValue ? JSON.stringify(this.stripSensitive(dto.oldValue)) : null,
        newValue: dto.newValue ? JSON.stringify(this.stripSensitive(dto.newValue)) : null,
      });

      await this.auditRepository.save(auditLog);
    } catch (error) {
      // Don't throw - audit failures should never break primary operations
      this.logger.error('Audit log creation failed', {
        action: dto.action,
        entityType: dto.entityType,
        entityId: dto.entityId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Log an audit entry within an existing transaction manager.
   *
   * Unlike `log()`, this method does NOT swallow errors — failures propagate
   * to the caller so the surrounding transaction can roll back atomically.
   * Use this when the audit write must be part of the same DB transaction as
   * the primary mutation (e.g. deactivation + session revocation).
   */
  async logWithManager(dto: CreateAuditLogDto, manager: EntityManager): Promise<void> {
    const ipAddress = dto.ipAddress ?? this.cls.get('ipAddress');
    const userAgent = dto.userAgent ?? this.cls.get('userAgent');

    const auditLog = manager.create(AuditLog, {
      ...dto,
      ipAddress,
      userAgent,
      oldValue: dto.oldValue ? JSON.stringify(this.stripSensitive(dto.oldValue)) : null,
      newValue: dto.newValue ? JSON.stringify(this.stripSensitive(dto.newValue)) : null,
    });

    await manager.save(AuditLog, auditLog);
  }

  /**
   * Find all audit logs with pagination and filtering
   * Admin/super_admin only
   *
   * Returns response DTOs with user names joined from users table
   */
  async findAll(
    query: AuditQueryDto,
    sort: AuditSortDto,
  ): Promise<PaginatedResponseDto<AuditLogResponseDto>> {
    const { page = 1, limit = 20, action, entityType, entityId, actorId, dateFrom, dateTo } = query;
    const { sortBy = 'createdAt', sortOrder = 'DESC' } = sort;

    const where: FindOptionsWhere<AuditLog> = {};
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (actorId) where.actorId = actorId;

    // Add date range filtering
    if (dateFrom || dateTo) {
      where.createdAt = Between(
        dateFrom ? new Date(dateFrom) : new Date(0),
        dateTo ? new Date(dateTo) : new Date(),
      );
    }

    const [data, total] = await this.auditRepository.findAndCount({
      where,
      order: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Get unique actor IDs to fetch user names
    const actorIds = [...new Set(data.map((log) => log.actorId))];
    const users = await this.userRepository.find({
      where: actorIds.map((id) => ({ id })),
      select: ['id', 'firstName', 'lastName'],
    });

    // Create a map of userId -> userName
    const userMap = new Map<string, string>();
    for (const user of users) {
      userMap.set(user.id, `${user.firstName} ${user.lastName}`);
    }

    // Map entities to response DTOs
    const responseDtos = data.map((entity) => {
      const userName = userMap.get(entity.actorId) || 'Unknown User';
      return AuditLogResponseDto.fromEntity(entity, userName);
    });

    return new PaginatedResponseDto(responseDtos, total, page, limit);
  }
}
