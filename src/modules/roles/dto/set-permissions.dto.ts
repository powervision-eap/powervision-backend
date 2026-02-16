import { IsString, IsBoolean, MaxLength, IsArray, ValidateNested } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class PermissionDto {
  @ApiProperty({ example: 'users' })
  @IsString()
  @MaxLength(50)
  module: string;

  @ApiProperty({ default: false })
  @IsBoolean()
  canCreate: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  canRead: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  canUpdate: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  canDelete: boolean;
}

export class SetPermissionsDto {
  @ApiProperty({ type: [PermissionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionDto)
  permissions: PermissionDto[];
}
