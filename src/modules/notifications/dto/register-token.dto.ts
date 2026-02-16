import { IsString, IsNotEmpty, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PUSH_PLATFORM } from '@/database/entities';

export class RegisterTokenDto {
  @ApiProperty({ enum: ['ios', 'android'] })
  @IsIn(PUSH_PLATFORM)
  platform: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token: string;
}
