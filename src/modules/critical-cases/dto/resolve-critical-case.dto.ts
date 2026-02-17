import { IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResolveCriticalCaseDto {
  @ApiProperty()
  @IsString()
  @MaxLength(5000)
  resolutionNotes: string;
}
