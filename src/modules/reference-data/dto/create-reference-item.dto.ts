import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  IsObject,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReferenceItemDto {
  @ApiProperty({ maxLength: 100, description: 'Category key (e.g. license_type, specialization)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category: string;

  @ApiProperty({ maxLength: 100, description: 'Machine-readable value key (e.g. lpc, full_time)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  value: string;

  @ApiProperty({ maxLength: 255, description: 'Human-readable display label' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsInt()
  @IsOptional()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ default: false, description: 'System items cannot be deleted' })
  @IsBoolean()
  @IsOptional()
  isSystem?: boolean;

  @ApiPropertyOptional({ description: 'Arbitrary JSON metadata (colour codes, icons, etc.)' })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Account UUID to scope this item to a specific account. ' +
      'Omit (or set null) for global items visible to all accounts.',
    type: String,
    format: 'uuid',
  })
  @IsUUID()
  @IsOptional()
  accountId?: string;
}
