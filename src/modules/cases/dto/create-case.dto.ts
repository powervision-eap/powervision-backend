import { IsString, IsOptional, IsIn, IsInt } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CASE_STATUS, CASE_PRIORITY, CaseStatus, CasePriority } from '@/database/entities';

export class CreateCaseDto {
  @ApiProperty()
  @IsString()
  employeeId: string;

  @ApiProperty()
  @IsString()
  accountId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  providerId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  problemCategoryId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  categoryCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  problemSubcategoryId?: string;

  @ApiPropertyOptional({ enum: CASE_STATUS, default: 'open' })
  @IsIn(CASE_STATUS)
  @IsOptional()
  status?: CaseStatus = 'open';

  @ApiPropertyOptional({ enum: CASE_PRIORITY, default: 'normal' })
  @IsIn(CASE_PRIORITY)
  @IsOptional()
  priority?: CasePriority = 'normal';

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  summary?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  sessionLimit?: number;
}
