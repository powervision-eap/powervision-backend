import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, Max } from 'class-validator';
import { PaginationDto } from './pagination.dto';

/**
 * Pagination DTO for admin-facing endpoints that need to fetch more rows
 * than the standard 100-row public cap (e.g. the Reference Data settings page
 * requests limit=200 to load all items in one pass).
 *
 * Keeps the public `PaginationDto` cap at 100 so normal API consumers
 * cannot abuse paginated endpoints.
 */
export class AdminPaginationDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Items per page (admin endpoints allow up to 500)',
    minimum: 1,
    maximum: 500,
    default: 20,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  @IsOptional()
  override limit?: number = 20;
}
