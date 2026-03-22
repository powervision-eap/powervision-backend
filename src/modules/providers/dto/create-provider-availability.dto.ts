import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, IsBoolean, IsDateString, IsOptional, Min, Max } from 'class-validator';

export class CreateProviderAvailabilityDto {
  @ApiPropertyOptional({ description: 'Day of week (0=Sun, 6=Sat). Omit for specific-date slots.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @ApiProperty({ example: '09:00', description: 'Start time in HH:MM format' })
  @IsString()
  startTime: string;

  @ApiProperty({ example: '17:00', description: 'End time in HH:MM format' })
  @IsString()
  endTime: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @ApiPropertyOptional({ example: '2026-04-15', description: 'ISO date for a specific-date slot' })
  @IsOptional()
  @IsDateString()
  specificDate?: string;

  @ApiPropertyOptional({ default: false, description: 'True = blocked/unavailable slot' })
  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @ApiPropertyOptional({ description: 'Reason for blocking (holiday, vacation, etc.)' })
  @IsOptional()
  @IsString()
  reason?: string;
}
