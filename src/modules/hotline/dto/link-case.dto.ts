import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LinkCaseDto {
  @ApiProperty()
  @IsString()
  caseId: string;
}
