import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, Max } from 'class-validator';

/**
 * Standalone pagination DTO for admin-facing endpoints that need to fetch more
 * rows than the standard 100-row public cap (e.g. the Reference Data and
 * Service Types settings pages request limit=500 to load all items in one pass).
 *
 * Does NOT extend PaginationDto intentionally — class-validator walks the full
 * prototype chain and applies ALL ancestor decorators, so extending PaginationDto
 * (which has @Max(100)) would cause its @Max(100) to conflict with our @Max(500)
 * and reject any limit > 100.
 */
export class AdminPaginationDto {
  @ApiPropertyOptional({
    description: 'Page number (1-based)',
    minimum: 1,
    default: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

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
  limit?: number = 20;

  get skip(): number {
    return ((this.page ?? 1) - 1) * (this.limit ?? 20);
  }
}
