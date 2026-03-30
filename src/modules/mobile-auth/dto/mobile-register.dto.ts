import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsOptional,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsAllowedEmailSubaddress,
  STRONG_PASSWORD_REGEX,
  STRONG_PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '@/common/validators';

export class MobileRegisterDto {
  @ApiProperty({ description: 'Company code from employer' })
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
  firstName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty()
  @IsEmail()
  @Transform(({ value }: { value: string }) => value?.toLowerCase().trim())
  @IsAllowedEmailSubaddress()
  email: string;

  @ApiProperty({
    description: 'Min 12 chars, uppercase, lowercase, number, special char (@$!%*?&#)',
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}
