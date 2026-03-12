import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsBoolean,
  IsUUID,
  IsNumber,
  IsIn,
  ValidateIf,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CONTRACT_STATUS } from '../../../database/entities/contract.entity';

export class CreateContractDto {
  @ApiProperty()
  @IsUUID()
  accountId: string;

  @ApiProperty()
  @IsString()
  contractNumber: string;

  @ApiProperty()
  @IsDateString()
  startDate: string;

  @ApiProperty()
  @IsDateString()
  endDate: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  sessionLimit: number;

  @ApiPropertyOptional({ default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  sessionsUsed?: number;

  @ApiPropertyOptional({ default: 'active', enum: CONTRACT_STATUS })
  @IsString()
  @IsIn(CONTRACT_STATUS)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  programType?: string;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  dependentsIncluded?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  postEmploymentDays?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  contractType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  clientType?: string;

  @ApiPropertyOptional({ default: 'PHP', enum: ['PHP', 'USD'] })
  @IsIn(['PHP', 'USD'])
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  rate?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  rateType?: string;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  dataDestructionRequired?: boolean;

  @ApiPropertyOptional({
    description: 'Data retention period in months. Required when dataDestructionRequired is true.',
  })
  @ValidateIf((o: CreateContractDto) => o.dataDestructionRequired === true)
  @IsNotEmpty({ message: 'retentionPeriodMonths is required when dataDestructionRequired is true' })
  @IsInt()
  @Min(1)
  @Max(120)
  retentionPeriodMonths?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Premium Access (Wellbeing Assessment Reports)',
  })
  @IsBoolean()
  @IsOptional()
  premiumAccess?: boolean;
}
