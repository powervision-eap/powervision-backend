import { IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ReviewCriticalCaseDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  resolutionNotes?: string;
}
