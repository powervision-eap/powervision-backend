import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateCaseNoteDto {
  @ApiProperty()
  @IsString()
  content: string;
}
