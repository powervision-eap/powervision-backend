import { IsString, IsOptional, IsBoolean, MaxLength, IsEmail, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SERVICE_RECIPIENT } from '../../../database/entities/service-code.entity';

export class CreateServiceCodeDto {
  @ApiProperty({ maxLength: 20 })
  @IsString()
  @MaxLength(20)
  code: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    description:
      'Service code category value — must match a value in reference_items where category = "service_code_category"',
    example: 'individual',
  })
  @IsString()
  @MaxLength(50)
  category: string;

  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  requestProcessorEmail?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isBillable?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: SERVICE_RECIPIENT })
  @IsIn([...SERVICE_RECIPIENT])
  @IsOptional()
  serviceRecipient?: string;
}
