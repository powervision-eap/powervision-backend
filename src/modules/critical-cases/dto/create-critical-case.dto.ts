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

  @ApiProperty()
  @IsString()
  assessmentNotes: string;

  @ApiProperty()
  @IsString()
  actionTaken: string;

  @ApiProperty()
  @IsString()
  assessedBy: string;

  @ApiPropertyOptional({ default: 'active' })
  @IsString()
  @IsOptional()
  status?: string = 'active';
}
