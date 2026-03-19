import { IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RISK_LEVEL, RiskLevel } from '@/database/entities';

export class CreateCriticalCaseDto {
  @ApiProperty()
  @IsString()
  caseId: string;

  @ApiProperty({ enum: RISK_LEVEL })
  @IsIn(RISK_LEVEL)
  riskLevel: RiskLevel;

  @ApiProperty()
  @IsString()
  riskType: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  assessmentNotes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  actionTaken?: string;

  @ApiPropertyOptional({ default: 'active' })
  @IsIn(['active', 'under_review', 'resolved', 'escalated'])
  @IsOptional()
  status?: string = 'active';
}
