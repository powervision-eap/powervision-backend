import { PartialType } from '@nestjs/swagger';
import { CreateAccountPocDto } from './create-account-poc.dto';
export class UpdateAccountPocDto extends PartialType(CreateAccountPocDto) {}
