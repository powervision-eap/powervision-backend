import { IsString, IsOptional, IsBoolean, IsUUID, IsArray, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateEmailTemplateDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  accountId?: string;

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
}
