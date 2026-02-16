import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, IsEnum } from 'class-validator';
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
}

export class AuditSortDto extends SortDto {
  @ApiPropertyOptional({
    description: 'Sort field',
    enum: ['createdAt', 'action', 'entityType'],
    default: 'createdAt',
  })
  @IsString()
  @IsOptional()
  sortBy?: string = 'createdAt';
}
