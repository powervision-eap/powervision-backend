import { IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CALL_TYPE, CallType } from '@/database/entities';

export class CreateHotlineLogDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  callerId?: string;

  @ApiProperty()
  @IsString()
  accountId: string;

  @ApiProperty()
  @IsString()
  callerName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  callerPhone?: string;

  @ApiProperty({ enum: CALL_TYPE })
  @IsIn(CALL_TYPE)
  callType: CallType;

  @ApiProperty()
  @IsString()
  summary: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  caseId?: string;

  @ApiProperty()
  @IsString()
  receivedBy: string;
}
