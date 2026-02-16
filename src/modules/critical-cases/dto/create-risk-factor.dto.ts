import { IsString, IsOptional, IsBoolean, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RISK_FACTOR_TYPE, RiskFactorType } from '@/database/entities';

export class CreateRiskFactorDto {
  @ApiProperty({ enum: RISK_FACTOR_TYPE })
  @IsIn(RISK_FACTOR_TYPE)
  type: RiskFactorType;

  @ApiProperty()
  @IsString()
  factor: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isChecked?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}
