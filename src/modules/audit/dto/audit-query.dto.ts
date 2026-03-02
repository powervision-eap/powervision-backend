import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, IsEnum, IsISO8601, IsIn } from 'class-validator';
import { PaginationDto, SortOrder } from '@/common/dto';
import { AUDIT_ACTION, type AuditAction } from '@/database/entities';

const AUDIT_SORT_FIELDS = ['createdAt', 'action', 'entityType'] as const;

/**
 * Combined query DTO for listing audit logs.
 *
 * Previously the controller used two separate @Query() bindings
 * (AuditQueryDto + AuditSortDto). With forbidNonWhitelisted: true,
 * AuditSortDto would reject page/limit and vice-versa, causing 400s.
 * Sort fields are now part of this single DTO.
 */
export class AuditQueryDto extends PaginationDto {
  // ── Filters ───────────────────────────────────────────────────────────────

  @ApiPropertyOptional({ description: 'Filter by action', enum: AUDIT_ACTION })
  @IsEnum(AUDIT_ACTION)
  @IsOptional()
  action?: AuditAction;

  @ApiPropertyOptional({ description: 'Filter by entity type' })
  @IsString()
  @IsOptional()
  entityType?: string;

  @ApiPropertyOptional({ description: 'Filter by entity ID' })
  @IsUUID()
  @IsOptional()
  entityId?: string;

  @ApiPropertyOptional({ description: 'Filter by actor ID' })
  @IsUUID()
  @IsOptional()
  actorId?: string;

  @ApiPropertyOptional({ description: 'Filter by date from (ISO 8601)' })
  @IsISO8601()
  @IsOptional()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Filter by date to (ISO 8601)' })
  @IsISO8601()
  @IsOptional()
  dateTo?: string;

  // ── Sort ──────────────────────────────────────────────────────────────────

  @ApiPropertyOptional({
    description: 'Field to sort by',
    enum: AUDIT_SORT_FIELDS,
    default: 'createdAt',
  })
  @IsIn(AUDIT_SORT_FIELDS)
  @IsOptional()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional({
    description: 'Sort order',
    enum: SortOrder,
    default: SortOrder.DESC,
  })
  @IsEnum(SortOrder)
  @IsOptional()
  sortOrder?: SortOrder = SortOrder.DESC;
}

/**
 * @deprecated Use AuditQueryDto directly — sort fields are now merged in.
 * Kept for backward compatibility with existing service/controller call-sites
 * that destructure sort separately; remove once those are updated.
 */
export class AuditSortDto {
  sortBy?: string = 'createdAt';
  sortOrder?: SortOrder = SortOrder.DESC;
}
