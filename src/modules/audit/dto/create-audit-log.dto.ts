import { IsNotEmpty, IsString, IsUUID, IsOptional, IsEnum } from 'class-validator';
import { AUDIT_ACTION, type AuditAction } from '@/database/entities';

/**
 * DTO for creating audit log entries
 * Single Responsibility: Validates audit log creation data only
 */
export class CreateAuditLogDto {
  @IsEnum(AUDIT_ACTION)
  @IsNotEmpty()
  action: AuditAction;

  @IsString()
  @IsNotEmpty()
  entityType: string;

  @IsUUID()
  @IsNotEmpty()
  entityId: string;

  @IsUUID()
  @IsNotEmpty()
  actorId: string;

  @IsOptional()
  oldValue?: unknown;

  @IsOptional()
  newValue?: unknown;

  @IsString()
  @IsOptional()
  ipAddress?: string;

  @IsString()
  @IsOptional()
  userAgent?: string;
}
