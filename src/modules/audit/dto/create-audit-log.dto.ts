import { IsNotEmpty, IsString, IsUUID, IsOptional, IsEnum, ValidateIf } from 'class-validator';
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

  @ValidateIf((o: CreateAuditLogDto) => o.entityId !== null && o.entityId !== undefined)
  @IsUUID()
  entityId?: string | null;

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
