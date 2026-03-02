import { IsString, IsIn, MaxLength, IsArray, ValidateNested } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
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

  @ApiProperty({
    enum: LEGACY_ACCESS_LEVELS,
    example: 'read',
    description: 'Access level: none | restricted | navigate | read | create | write | full',
  })
  @IsIn([...LEGACY_ACCESS_LEVELS])
  accessLevel: LegacyAccessLevel;
}

export class SetPermissionsDto {
  @ApiProperty({ type: [PermissionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionDto)
  permissions: PermissionDto[];
}
