import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsBoolean,
  IsDateString,
  IsOptional,
  Matches,
  Min,
  Max,
} from 'class-validator';

export class CreateProviderAvailabilityDto {
  /**
   * Day of week (0=Sun … 6=Sat) for recurring rules.
   * If `specificDate` is provided, `dayOfWeek` is ignored (one-time override).
   * Otherwise, `dayOfWeek` + `isRecurring` define the recurring rule.
   */
  @ApiPropertyOptional({ description: 'Day of week (0=Sun, 6=Sat). Omit for specific-date slots.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @ApiProperty({ example: '09:00', description: 'Start time in HH:MM format' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be in HH:MM format' })
  startTime: string;

  @ApiProperty({ example: '17:00', description: 'End time in HH:MM format' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be in HH:MM format' })
  endTime: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  /**
   * ISO date string for a one-time slot. When present, takes precedence over `dayOfWeek`;
   * the slot applies only to this specific date and is not treated as a recurring rule.
   */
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
