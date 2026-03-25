import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsOptional,
  IsUUID,
  IsBoolean,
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

export class CreateUserDto {
  @ApiProperty()
  @IsEmail()
  @Transform(({ value }: { value: string }) => value?.toLowerCase().trim())
  @IsAllowedEmailSubaddress()
  email: string;

  @ApiPropertyOptional({
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
    description: 'Leave blank to auto-generate a temporary password',
  })
  @IsOptional()
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  password?: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiPropertyOptional({ description: 'Legacy role string for backward compatibility' })
  @IsString()
  @IsOptional()
  role?: string;

  @ApiPropertyOptional({
    description: 'UUID of the linked Role entity (preferred over role string)',
  })
  @IsUUID()
  @IsOptional()
  roleId?: string;

  @ApiPropertyOptional({ description: 'Whether the user account is active' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Whether this user is also a provider' })
  @IsBoolean()
  @IsOptional()
  isProvider?: boolean;

  @ApiPropertyOptional({ description: 'Whether this user is a HR Point of Contact for an account' })
  @IsBoolean()
  @IsOptional()
  isHrPoc?: boolean;

  @ApiPropertyOptional({
    description: 'Account (company) this user is scoped to — for employees and HR POCs',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;
}
