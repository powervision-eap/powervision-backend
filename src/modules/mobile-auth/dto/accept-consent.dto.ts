import { IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AcceptConsentDto {
  @ApiProperty()
  @IsString()
  @MaxLength(20)
  version: string;

  @ApiProperty()
  @IsString()
  @MaxLength(10000)
  consentText: string;
}
