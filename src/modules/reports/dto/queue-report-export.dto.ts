import { IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class QueueReportExportDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  type: string;

  @ApiProperty()
  @IsString()
  @MaxLength(20)
  format: string;

  @ApiPropertyOptional()
  @IsOptional()
  filters?: Record<string, string>;
}
