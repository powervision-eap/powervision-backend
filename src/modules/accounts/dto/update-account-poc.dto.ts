import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateAccountPocDto } from './create-account-poc.dto';
export class UpdateAccountPocDto extends PartialType(
  OmitType(CreateAccountPocDto, ['code'] as const),
) {}
