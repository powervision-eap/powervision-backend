import { IsString, IsOptional, MaxLength, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRoleDto {
  @ApiProperty({ maxLength: 50, example: 'eap_counselor' })
  @IsString()
  @MaxLength(50)
  name: string;

  @ApiProperty({ maxLength: 100, example: 'EAP Counselor' })
  @IsString()
  @MaxLength(100)
  displayName: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // ── Platform access flags ───────────────────────────────────────────────

  @ApiPropertyOptional({ default: false, description: 'Can access the admin panel' })
  @IsOptional()
  @IsBoolean()
  adminAccess?: boolean;

  @ApiPropertyOptional({ default: true, description: 'Can log into the CMS web portal' })
  @IsOptional()
  @IsBoolean()
  cmsAccess?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Can log into the mobile app' })
  @IsOptional()
  @IsBoolean()
  mobileAccess?: boolean;
}
