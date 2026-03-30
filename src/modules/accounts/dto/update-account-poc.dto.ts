import { PartialType } from '@nestjs/swagger';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { CreateAccountPocDto } from './create-account-poc.dto';
import { ACCOUNT_POC_STATUS, AccountPocStatus } from '@/database/entities';

export class UpdateAccountPocDto extends PartialType(CreateAccountPocDto) {
  @ApiPropertyOptional({ enum: ACCOUNT_POC_STATUS })
  @IsString()
  @IsIn(ACCOUNT_POC_STATUS)
  @IsOptional()
  status?: AccountPocStatus;
}
