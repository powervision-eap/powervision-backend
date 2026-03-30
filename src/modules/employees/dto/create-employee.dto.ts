import {
  IsString,
  IsOptional,
  IsEmail,
  IsIn,
  IsDateString,
  IsNotEmpty,
  IsObject,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EMPLOYEE_STATUS, EmployeeStatus } from '@/database/entities';
import { IsAllowedEmailSubaddress } from '@/common/validators';

export class CreateEmployeeDto {
  @ApiProperty()
  @IsString()
  accountId: string;

  /** Optional — auto-generated server-side when not provided (quick registration flow). */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  employeeNumber?: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiProperty()
  @IsEmail()
  @Transform(({ value }: { value: string }) => value?.toLowerCase().trim())
  @IsAllowedEmailSubaddress()
  email: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  department?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  position?: string;

  @ApiPropertyOptional({ enum: EMPLOYEE_STATUS, default: 'pending' })
  @IsIn(EMPLOYEE_STATUS)
  @IsOptional()
  status?: EmployeeStatus = 'pending';

  @ApiProperty()
  @IsNotEmpty()
  @IsDateString()
  hireDate: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  separationDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  terminatedDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  emergencyContactRelationship?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  sourceOfEapInfo?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  officeLocation?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  division?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  businessUnit?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  entity?: string;

  /**
   * Read-only in practice — the service always overrides this from the linked account.
   * Exposed in the DTO so Swagger documents the field and existing callers that send it
   * are not rejected by the whitelist pipe.
   */
  @ApiPropertyOptional({ description: 'Auto-populated from the linked account on creation' })
  @IsString()
  @IsOptional()
  companyCode?: string;

  @ApiPropertyOptional({ description: 'Dynamic custom field values keyed by fieldKey' })
  @IsObject()
  @IsOptional()
  customFields?: Record<string, string>;
}
