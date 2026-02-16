import { IsString, IsNotEmpty, IsOptional, IsIn, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CONTENT_TYPE } from '@/database/entities';

export class SendMessageDto {
  @ApiProperty()
  @IsUUID()
  caseId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ enum: ['text', 'image', 'file'] })
  @IsOptional()
  @IsIn(CONTENT_TYPE)
  contentType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileUrl?: string;
}
