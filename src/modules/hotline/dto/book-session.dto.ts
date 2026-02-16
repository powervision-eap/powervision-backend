import { IsString, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BookSessionDto {
  @ApiProperty()
  @IsString()
  caseId: string;

  @ApiProperty()
  @IsString()
  providerId: string;

  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  sessionType?: string;
}
