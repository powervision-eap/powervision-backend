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
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CONTRACT_STATUS,
  BILLING_FREQUENCY,
  BILLING_TIMING,
} from '../../../database/entities/contract.entity';

export class ServiceTypeAllocationDto {
  @ApiProperty({ description: 'UUID of the service code' })
  @IsUUID()
  serviceCodeId: string;

  @ApiProperty({
    enum: ['plan', 'ppu'],
    description:
      '"plan" = included in contract plan; "ppu" = pay-per-use (sessionLimit acts as a cap)',
  })
  @IsIn(['plan', 'ppu'])
  billingType: 'plan' | 'ppu';

  /**
   * New format: array of modality reference-data values (e.g. ['face_to_face', 'online']).
   * When present, `modality` is ignored for business logic (kept only for legacy reads).
   */
  @ApiPropertyOptional({
    type: [String],
    description:
      'Delivery modalities for this service type (reference-data values, e.g. face_to_face, online, pv_office, client_office).',
  })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @IsOptional()
  modalities?: string[];

  /**
   * New format: per-modality prices keyed by reference-data value.
   * e.g. { face_to_face: 800, online: 600 }
   */
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'number', nullable: true },
    description: 'Price per session keyed by modality reference-data value.',
    nullable: true,
  })
  @IsOptional()
  modalityPrices?: Record<string, number | null> | null;

  /**
   * Legacy single-modality field — kept for backward compatibility.
   * New submissions should use `modalities[]` + `modalityPrices` instead.
   */
  @ApiPropertyOptional({
    description: 'Legacy: single delivery modality (deprecated — use modalities[]).',
  })
  @IsString()
  @IsOptional()
  modality?: string;

  /** Legacy face-to-face price — kept for backward compatibility. */
  @ApiPropertyOptional({
    description: 'Legacy: price per face-to-face session (use modalityPrices instead).',
    nullable: true,
  })
  @ValidateIf(
    (o: ServiceTypeAllocationDto) => o.faceToFacePrice !== null && o.faceToFacePrice !== undefined,
  )
  @IsNumber()
  @Min(0)
  @IsOptional()
  faceToFacePrice?: number | null;

  /** Legacy online price — kept for backward compatibility. */
  @ApiPropertyOptional({
    description: 'Legacy: price per online session (use modalityPrices instead).',
    nullable: true,
  })
  @ValidateIf(
    (o: ServiceTypeAllocationDto) => o.onlinePrice !== null && o.onlinePrice !== undefined,
  )
  @IsNumber()
  @Min(0)
  @IsOptional()
  onlinePrice?: number | null;

  @ApiProperty({
    description: 'Session count for this type. null = unlimited. For PPU this is the max cap.',
    nullable: true,
  })
  @ValidateIf((o: ServiceTypeAllocationDto) => o.sessionLimit !== null)
  @IsInt()
  @Min(0)
  sessionLimit: number | null;
}

export class CreateContractDto {
  @ApiPropertyOptional({ description: 'Set automatically from URL param by the controller' })
  @IsUUID()
  @IsOptional()
  accountId?: string;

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
    description: 'Premium Access (Wellbeing Screening Reports)',
  })
  @IsBoolean()
  @IsOptional()
  premiumAccess?: boolean;

  @ApiProperty({ description: 'Number of employees covered under this contract' })
  @IsInt()
  @Min(0)
  contractedHeadcount: number;

  @ApiPropertyOptional({
    description: 'Optional one-time mobilization fee at contract start (contract currency).',
    nullable: true,
  })
  @ValidateIf(
    (o: CreateContractDto) => o.mobilizationFee !== null && o.mobilizationFee !== undefined,
  )
  @IsNumber()
  @Min(0)
  @IsOptional()
  mobilizationFee?: number | null;

  @ApiPropertyOptional({ description: 'Notes about the mobilization fee.', nullable: true })
  @IsString()
  @IsOptional()
  mobilizationFeeNotes?: string | null;

  @ApiPropertyOptional({
    type: [ServiceTypeAllocationDto],
    description: 'Allowed sessions per service type — [{ serviceCodeId, sessionLimit }]',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceTypeAllocationDto)
  @IsOptional()
  serviceTypeAllocations?: ServiceTypeAllocationDto[];

  @ApiPropertyOptional({ enum: BILLING_FREQUENCY })
  @IsIn([...BILLING_FREQUENCY])
  @IsOptional()
  billingFrequency?: string;

  @ApiPropertyOptional({ enum: BILLING_TIMING })
  @IsIn([...BILLING_TIMING])
  @IsOptional()
  billingTiming?: string;

  @ApiPropertyOptional({
    description: 'Max sessions allowed during post-employment period',
    nullable: true,
  })
  @ValidateIf(
    (o: CreateContractDto) =>
      o.postEmploymentSessionsAllowed !== null && o.postEmploymentSessionsAllowed !== undefined,
  )
  @IsInt()
  @Min(0)
  @IsOptional()
  postEmploymentSessionsAllowed?: number | null;

  @ApiPropertyOptional({
    description: 'Months after contract end to complete open cases',
    nullable: true,
  })
  @ValidateIf(
    (o: CreateContractDto) =>
      o.casesCompletionWindowMonths !== null && o.casesCompletionWindowMonths !== undefined,
  )
  @IsInt()
  @Min(1)
  @IsOptional()
  casesCompletionWindowMonths?: number | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Whether this contract is an extension of a prior contract',
  })
  @IsBoolean()
  @IsOptional()
  isExtension?: boolean;
}
