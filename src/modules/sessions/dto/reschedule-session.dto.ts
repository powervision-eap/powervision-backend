import { IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RescheduleSessionDto {
  @ApiProperty({ description: 'New scheduled date/time (ISO 8601). Must be ≥24 h from now.' })
  @IsDateString()
  scheduledAt: string;
}
