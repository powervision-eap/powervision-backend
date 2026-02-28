import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  IsOptional,
  IsUUID,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiPropertyOptional({
    minLength: 8,
    description: 'Leave blank to auto-generate a temporary password',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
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
}
