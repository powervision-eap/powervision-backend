import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SetInitialPasswordDto {
  @ApiProperty({ description: 'Temporary token issued on first login' })
  @IsString()
  tempToken: string;

  @ApiProperty({ description: 'New password' })
  @IsString()
  @MinLength(12)
  newPassword: string;
}
