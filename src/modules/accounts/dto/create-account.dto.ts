import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsBoolean,
  IsUUID,
  IsIn,
  IsArray,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { INDUSTRY, Industry, VAT_STATUS, VatStatus } from '@/database/entities/account.entity';

export class CreateAccountDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional({ enum: INDUSTRY })
  @IsIn([...INDUSTRY])
  @IsOptional()
  industry?: Industry;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  address: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  state?: string;

  @ApiPropertyOptional({ default: 'PH' })
  @IsString()
  @IsOptional()
  country?: string = 'PH';

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  zipCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  website?: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(20)
  @IsOptional()
  companyCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  secondaryLogoUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  faviconUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  brandColor?: string;

  @ApiPropertyOptional({ enum: VAT_STATUS })
  @IsIn([...VAT_STATUS])
  @IsOptional()
  vatStatus?: VatStatus;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  tin?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  inceptionDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  terminationDate?: string;

  @ApiPropertyOptional({
    description: 'Account type — value from the account_type reference data category',
  })
  @IsString()
  @IsOptional()
  accountType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  alias?: string;

  @ApiPropertyOptional({ type: [String], description: 'Alternate company names / trade names' })
  @IsArray()
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  @IsOptional()
  companyAliases?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  primaryOffice?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  billingAddress?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  billingCity?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  billingState?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  billingZipCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  billingCountry?: string;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  billingSameAsMailing?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  infomercialsFormat?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  managerId?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Set to null to clear the parent (promote to top-level).',
  })
  @ValidateIf((o: CreateAccountDto) => o.parentAccountId !== null)
  @IsUUID()
  @IsOptional()
  parentAccountId?: string | null;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  categorySetId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  birExemptionCertRef?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  brandName?: string;
}
