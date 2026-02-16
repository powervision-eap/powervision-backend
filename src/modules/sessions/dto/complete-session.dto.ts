import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CompleteSessionDto {
  @ApiProperty({ description: 'Session duration in minutes' })
  @IsInt()
  @Min(1)
  duration: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}
