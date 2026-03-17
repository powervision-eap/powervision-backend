import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminPaginationDto } from '@/common/dto';

/**
 * Query params for GET /service-codes.
 * Extends AdminPaginationDto (limit up to 500) so the service-types
 * settings page can fetch all codes in a single request.
 */
export class ServiceCodesQueryDto extends AdminPaginationDto {
  @ApiPropertyOptional({ description: 'Search by name or code' })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  search?: string;

  /**
   * Comma-separated category values, e.g. `individual,organizational`.
   * Used to filter service codes by their category.
   */
  @ApiPropertyOptional({ description: 'Filter by category values (comma-separated)' })
  @IsString()
  @IsOptional()
  categories?: string;
}
