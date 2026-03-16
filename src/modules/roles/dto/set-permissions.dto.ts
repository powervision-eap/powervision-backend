import {
  IsString,
  IsIn,
  IsOptional,
  IsBoolean,
  MaxLength,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  LEGACY_ACCESS_LEVELS,
  LegacyAccessLevel,
} from '@/database/entities/role-permission.entity';
import { ALL_MODULE_KEYS } from '@/common/constants/module-keys';

export class PermissionDto {
  @ApiProperty({
    example: 'scheduler_portal',
    description: 'Module key (must match a PV_MODULES constant)',
  })
  @IsString()
  @MaxLength(60)
  @IsIn([...ALL_MODULE_KEYS], {
    message: (args) =>
      `"${args.value}" is not a valid module key. Must be one of: ${[...ALL_MODULE_KEYS].join(', ')}`,
  })
  module: string;

  // ── Legacy field (backward compat) ───────────────────────────────────────
  // Still accepted so existing callers continue to work. When individual flags
  // are provided (any of the can* fields below), they take precedence and
  // accessLevel is ignored. Allows progressive migration to flag-based payload.
  @ApiPropertyOptional({
    enum: LEGACY_ACCESS_LEVELS,
    example: 'read',
    description:
      'Legacy access level. Ignored when individual boolean flags are provided. ' +
      'Accepted for backward compatibility only.',
  })
  @IsOptional()
  @IsIn([...LEGACY_ACCESS_LEVELS])
  accessLevel?: LegacyAccessLevel;

  // ── Independent action flags (UAT #9) ────────────────────────────────────
  // When any flag is present the backend uses them directly, enabling
  // combinations that the legacy tier model cannot express (e.g. Read + Delete
  // without Create/Update).

  @ApiPropertyOptional({ description: 'User can see the module in navigation' })
  @IsOptional()
  @IsBoolean()
  canNavigate?: boolean;

  @ApiPropertyOptional({ description: 'User can view / read data in this module' })
  @IsOptional()
  @IsBoolean()
  canRead?: boolean;

  @ApiPropertyOptional({ description: 'User can create new entries' })
  @IsOptional()
  @IsBoolean()
  canCreate?: boolean;

  @ApiPropertyOptional({ description: 'User can edit existing entries' })
  @IsOptional()
  @IsBoolean()
  canUpdate?: boolean;

  @ApiPropertyOptional({ description: 'User can delete entries' })
  @IsOptional()
  @IsBoolean()
  canDelete?: boolean;

  @ApiPropertyOptional({ description: 'Access is restricted to own records only' })
  @IsOptional()
  @IsBoolean()
  isRestricted?: boolean;
}

export class SetPermissionsDto {
  @ApiProperty({ type: [PermissionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionDto)
  permissions: PermissionDto[];
}
