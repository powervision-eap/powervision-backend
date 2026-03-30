import {
  IsString,
  IsOptional,
  IsUUID,
  IsInt,
  Min,
  IsBoolean,
  IsIn,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PROBLEM_CATEGORY_TYPE } from '@/database/entities/problem-category.entity';

export class CreateProblemCategoryDto {
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiProperty({ maxLength: 20 })
  @IsString()
  @MaxLength(20)
  code: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  categorySetId?: string;

  @ApiPropertyOptional({ enum: PROBLEM_CATEGORY_TYPE })
  @IsString()
  @IsIn([...PROBLEM_CATEGORY_TYPE])
  @IsOptional()
  type?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  sequence?: number;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  /**
   * When set, this category is a sub-issue nested under the given parent.
   * Omit (or set to null) for top-level primary presenting issues.
   */
  @ApiPropertyOptional({ description: 'Parent category UUID — set to make this a sub-issue' })
  @IsUUID()
  @IsOptional()
  parentCategoryId?: string;
}
