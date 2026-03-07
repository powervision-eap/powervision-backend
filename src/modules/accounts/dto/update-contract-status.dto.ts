import { IsString, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CONTRACT_STATUS } from '@/database/entities/contract.entity';

export class UpdateContractStatusDto {
  @ApiProperty({ enum: CONTRACT_STATUS })
  @IsString()
  @IsIn([...CONTRACT_STATUS])
  status: string;
}
