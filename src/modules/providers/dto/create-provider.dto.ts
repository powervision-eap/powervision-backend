import {
  IsString,
  IsOptional,
  IsEmail,
  IsBoolean,
  IsArray,
  IsDateString,
  IsIn,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsAllowedEmailSubaddress } from '@/common/validators';
import { PROVIDER_STATUS } from '@/database/entities/provider.entity';

export class LicenseEntryDto {
  @ApiPropertyOptional() @IsString() @IsOptional() licenseNumber?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() licenseType?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() licenseExpiration?: string;
}

export class EducationDto {
  @ApiPropertyOptional() @IsString() @IsOptional() degree?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() institution?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() fieldOfStudy?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() yearGraduated?: string;
}

export class CertificationDto {
  @ApiPropertyOptional() @IsString() @IsOptional() certificationName?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() issuingOrganization?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() certificationNumber?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() issueDate?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() expiryDate?: string;
}

export class CreateProviderDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'UUID of the linked User entity' })
  @IsUUID('4')
  @IsOptional()
  userId?: string;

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

  @ApiPropertyOptional({
    description: 'Personal / mobile phone number in E.164 format, e.g. +639171234567',
  })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    description: 'Work / office phone number in E.164 format, e.g. +6328881234',
  })
  @IsString()
  @IsOptional()
  workPhone?: string;

  @ApiPropertyOptional({ description: 'Professional title (e.g. Dr., Mr., Ms., Mrs.)' })
  @IsString()
  @MaxLength(20)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  licenseNumber?: string;

  @ApiPropertyOptional({ description: 'Reference data value for license type (e.g. lpc, lcsw)' })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  licenseTypeValue?: string;

  @ApiPropertyOptional({
    type: [LicenseEntryDto],
    description: 'All license entries (primary + additional)',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LicenseEntryDto)
  @IsOptional()
  licenses?: LicenseEntryDto[];

  @ApiPropertyOptional({
    description: 'Reference data value for provider type (e.g. full_time, part_time)',
  })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  providerTypeValue?: string;

  @ApiPropertyOptional({ type: [String], description: 'List of counseling specializations' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  specializations?: string[];

  @ApiPropertyOptional({ description: 'Free-text notes about specializations or custom entries' })
  @IsString()
  @IsOptional()
  specializationNotes?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean = true;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  personnelId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  team?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  activities?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  serviceTypes?: string[];

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ default: 'active', enum: PROVIDER_STATUS })
  @IsString()
  @IsIn([...PROVIDER_STATUS])
  @IsOptional()
  providerStatus?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  bio?: string;

  @ApiPropertyOptional({ type: [EducationDto], description: 'Education background entries' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EducationDto)
  @IsOptional()
  educations?: EducationDto[];

  @ApiPropertyOptional({ type: [CertificationDto], description: 'Professional certifications' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CertificationDto)
  @IsOptional()
  certifications?: CertificationDto[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Languages the provider can conduct sessions in (reference-data values from category `language`)',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  languages?: string[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Dialects the provider can use during sessions (reference-data values from category `dialect`)',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  dialects?: string[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Session delivery modalities the provider supports (reference-data values from category `modality`, e.g. online, face_to_face)',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  sessionModes?: string[];
}
