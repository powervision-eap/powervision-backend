import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsBoolean,
  IsUUID,
  IsIn,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ACCOUNT_TYPE,
  AccountType,
  INDUSTRY,
  Industry,
  VAT_STATUS,
  VatStatus,
} from '@/database/entities/account.entity';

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

  @ApiProperty({ enum: VAT_STATUS })
  @IsIn(VAT_STATUS)
  vatStatus: VatStatus;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  tin: string;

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

  @ApiPropertyOptional({ enum: ACCOUNT_TYPE })
  @IsIn([...ACCOUNT_TYPE])
  @IsOptional()
  accountType?: AccountType;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  alias?: string;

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

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  parentAccountId?: string;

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
