import { IsOptional, IsArray, IsString, IsBoolean, IsDateString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSafetyPlanDto {
  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsOptional()
  warningSignals?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsOptional()
  copingStrategies?: string[];

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  supportContacts?: Record<string, string>[];

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  emergencyContacts?: Record<string, string>[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  environmentSafetySteps?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  agreedByEmployee?: boolean;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  reviewDate?: string;
}
