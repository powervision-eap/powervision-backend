import { IsString, IsNotEmpty, IsOptional, IsDateString, IsUUID, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiProperty()
  @IsUUID()
  caseId: string;

  @ApiProperty()
  @IsUUID()
  providerId: string;

  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sessionType?: string;
}

export class RescheduleBookingDto {
  @ApiProperty()
  @IsDateString()
  newScheduledAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CancelBookingDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class RecordConsentDto {
  @ApiProperty({ description: 'Consent version identifier' })
  @IsString()
  @IsNotEmpty()
  version: string;

  @ApiProperty({ description: 'Full consent text shown to user' })
  @IsString()
  @IsNotEmpty()
  consentText: string;

  @ApiProperty({ description: 'Whether the user accepted the consent' })
  @IsBoolean()
  isAccepted: boolean;
}
