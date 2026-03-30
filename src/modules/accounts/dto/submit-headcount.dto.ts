import { IsInt, Min, IsDateString, IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubmitHeadcountDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  headcount: number;

  @ApiProperty({ description: 'Effective date (YYYY-MM-DD)' })
  @IsDateString()
  effectiveDate: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Number of employees who separated since last submission' })
  @IsInt()
  @Min(0)
  @IsOptional()
  separatedEmployees?: number;
}
