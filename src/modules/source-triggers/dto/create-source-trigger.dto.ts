import {
  IsString,
  IsOptional,
  IsUUID,
  IsInt,
  Min,
  IsBoolean,
  IsIn,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SOURCE_TRIGGER_TYPE } from '@/database/entities/source-trigger.entity';

export class CreateSourceTriggerDto {
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiProperty({ maxLength: 20 })
  @IsString()
  @MaxLength(20)
  code: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: SOURCE_TRIGGER_TYPE })
  @IsString()
  @IsIn([...SOURCE_TRIGGER_TYPE])
  @IsOptional()
  type?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  sequence?: number;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  /**
   * When set, this record is a sub-option nested under the given parent trigger.
   * Omit (or set to null) for top-level source/trigger categories.
   */
  @ApiPropertyOptional({ description: 'Parent trigger UUID — set to make this a sub-option' })
  @IsUUID()
  @IsOptional()
  parentTriggerId?: string;
}
