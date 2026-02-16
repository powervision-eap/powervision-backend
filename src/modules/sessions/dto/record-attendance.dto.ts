import { IsString, IsOptional, IsIn, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const ATTENDANCE_VALUES = ['completed', 'no_show', 'cancelled', 'rescheduled'] as const;

export class RecordAttendanceDto {
  @ApiProperty({ enum: ATTENDANCE_VALUES })
  @IsIn(ATTENDANCE_VALUES)
  attendance: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  problemCategoryId?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  followUpRequired?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  followUpNotes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  cancellationReason?: string;

  @ApiPropertyOptional({ enum: ['client', 'provider'] })
  @IsIn(['client', 'provider'])
  @IsOptional()
  cancelledBy?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  noShowNotes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  duration?: number;
}
