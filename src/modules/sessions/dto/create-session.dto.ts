import { IsString, IsOptional, IsDateString, IsInt, IsIn, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SESSION_STATUS, SessionStatus } from '@/database/entities';

export class CreateSessionDto {
  @ApiProperty()
  @IsString()
  caseId: string;

  @ApiProperty()
  @IsString()
  providerId: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  sessionNumber: number;

  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  sessionType?: string;

  @ApiPropertyOptional({ enum: SESSION_STATUS, default: 'scheduled' })
  @IsIn(SESSION_STATUS)
  @IsOptional()
  status?: SessionStatus = 'scheduled';

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}
