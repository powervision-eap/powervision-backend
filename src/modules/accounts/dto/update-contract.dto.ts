import { PartialType } from '@nestjs/swagger';
import { CreateContractDto } from './create-contract.dto';
import { OmitType } from '@nestjs/swagger';

// Omit accountId from updates as it shouldn't change
export class UpdateContractDto extends PartialType(
  OmitType(CreateContractDto, ['accountId'] as const),
) {}
