import { IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyMfaDto {
  @ApiProperty({ description: 'Temporary token from login response' })
  @IsString()
  tempToken: string;

  @ApiProperty({ description: '6-digit OTP code', minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;
}
