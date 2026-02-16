import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MobileLoginDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  companyCode: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  employeeNumber: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class MobileVerifyOtpDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  tempToken: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code: string;
}

export class MobileRefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
