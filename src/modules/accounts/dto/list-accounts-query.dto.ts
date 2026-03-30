import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { PaginationDto } from '@/common/dto';

export class ListAccountsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Search accounts by name or company code (case-insensitive)',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'When true, only return top-level accounts (no parent). Defaults to false.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  topLevelOnly?: boolean = false;

  @ApiPropertyOptional({
    description: 'Exclude this account ID from results (e.g. prevent self-as-parent on edit).',
  })
  @IsOptional()
  @IsUUID()
  excludeId?: string;
}
