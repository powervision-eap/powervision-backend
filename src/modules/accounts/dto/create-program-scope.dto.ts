import {
  IsString,
  IsUUID,
  IsInt,
  IsBoolean,
  IsOptional,
  IsNumber,
  Min,
  IsIn,
  ValidateIf,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PROGRAM_SCOPE_MODE,
  PROGRAM_SCOPE_SUB_MODALITY,
} from '@/database/entities/program-scope.entity';

/**
 * Custom validator: ensures subModality belongs to the valid set for the given mode.
 *
 * Using a flat cross-mode list (Object.values(PROGRAM_SCOPE_SUB_MODALITY).flat()) and
 * @IsIn() would silently accept invalid cross-mode combinations like face_to_face + zoom.
 * This constraint reads o.mode at runtime and checks only the values valid for that mode.
 */
@ValidatorConstraint({ name: 'subModalityMatchesMode', async: false })
class SubModalityMatchesModeConstraint implements ValidatorConstraintInterface {
  validate(value: string, args: ValidationArguments): boolean {
    const obj = args.object as { mode: string };
    const validValues = PROGRAM_SCOPE_SUB_MODALITY[obj.mode];
    if (!Array.isArray(validValues)) return false;
    return validValues.includes(value);
  }

  defaultMessage(args: ValidationArguments): string {
    const obj = args.object as { mode: string };
    const validValues = PROGRAM_SCOPE_SUB_MODALITY[obj.mode];
    const options = Array.isArray(validValues) ? validValues.join(', ') : 'none';
    return `subModality must be a valid option for mode "${obj.mode}". Valid values: ${options}`;
  }
}

export class CreateProgramScopeDto {
  @ApiProperty()
  @IsUUID()
  serviceCodeId: string;

  @ApiProperty({ enum: PROGRAM_SCOPE_MODE })
  @IsString()
  @IsIn([...PROGRAM_SCOPE_MODE])
  mode: string;

  @ApiPropertyOptional({
    description:
      'Sub-modality for the selected service mode. Must be a valid value for the given mode ' +
      '(e.g. office/home_visit/field for face_to_face; zoom/teams/google_meet for virtual).',
  })
  @ValidateIf((o: CreateProgramScopeDto) => o.subModality !== undefined && o.subModality !== null)
  @IsString()
  @Validate(SubModalityMatchesModeConstraint)
  @IsOptional()
  subModality?: string;

  @ApiProperty({ description: 'Number of sessions included for employees' })
  @IsInt()
  @Min(0)
  sessionsIncludedEmployee: number;

  @ApiPropertyOptional({ description: 'Number of sessions included for dependents', default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  sessionsIncludedDependent?: number;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  ppuAvailable?: boolean;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  ppuRate?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  serviceType?: string;
}
