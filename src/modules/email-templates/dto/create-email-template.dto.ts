import {
  IsString,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsArray,
  IsIn,
  IsObject,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EMAIL_TEMPLATE_CATEGORIES,
  type EmailTemplateCategory,
} from '@/database/entities/email-template.entity';
import { IsValidDesignJson } from '@/common/validators';

export class CreateEmailTemplateDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  accountId?: string;

  @ApiProperty({
    enum: EMAIL_TEMPLATE_CATEGORIES,
    description: 'Feature category this template belongs to',
  })
  @IsIn(EMAIL_TEMPLATE_CATEGORIES)
  category: EmailTemplateCategory;

  @ApiProperty({ maxLength: 50 })
  @IsString()
  @MaxLength(50)
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  subject: string;

  @ApiProperty()
  @IsString()
  bodyHtml: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  bodyText?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  variables?: string[];

  @ApiPropertyOptional({ description: 'Custom HTML header override' })
  @IsString()
  @IsOptional()
  headerHtml?: string;

  @ApiPropertyOptional({
    description: 'Custom HTML footer override (disclaimer, unsubscribe text)',
  })
  @IsString()
  @IsOptional()
  footerHtml?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    description:
      'TipTap/Maily editor JSON (canonical design source). ' +
      'When present, @maily-to/render is used to render the email; bodyHtml is a safety fallback. ' +
      'NULL for legacy templates using the raw HTML editor.',
  })
  @IsOptional()
  @IsObject()
  @IsValidDesignJson()
  designJson?: Record<string, unknown>;
}
