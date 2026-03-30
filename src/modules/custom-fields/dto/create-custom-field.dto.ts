import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  IsIn,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CUSTOM_FIELD_TYPES } from '@/database/entities/custom-field-definition.entity';

export class CreateCustomFieldDto {
  @ApiProperty({ description: 'Account UUID this field belongs to' })
  @IsUUID()
  @IsNotEmpty()
  accountId: string;

  @ApiProperty({ default: 'employee', description: 'Which form this field appears on' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  formTarget: string = 'employee';

  @ApiProperty({ maxLength: 255, description: 'Display label for the field' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label: string;

  @ApiProperty({ enum: CUSTOM_FIELD_TYPES, description: 'text = free input, select = dropdown' })
  @IsIn(CUSTOM_FIELD_TYPES)
  fieldType: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsInt()
  @IsOptional()
  @Min(0)
  sortOrder?: number;
}
