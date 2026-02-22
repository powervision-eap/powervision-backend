import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, IsEnum, IsISO8601, IsIn } from 'class-validator';
import { PaginationDto, SortDto } from '@/common/dto';
import { AUDIT_ACTION, type AuditAction } from '@/database/entities';

export class AuditQueryDto extends PaginationDto {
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
}

const AUDIT_SORT_FIELDS = ['createdAt', 'action', 'entityType'] as const;

export class AuditSortDto extends SortDto {
  @ApiPropertyOptional({
    description: 'Sort field',
    enum: AUDIT_SORT_FIELDS,
    default: 'createdAt',
  })
  @IsIn(AUDIT_SORT_FIELDS)
  @IsOptional()
  sortBy?: string = 'createdAt';
}
