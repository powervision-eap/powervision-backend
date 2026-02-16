import { IsString, IsUUID, IsInt, IsBoolean, IsOptional, IsNumber, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProgramScopeDto {
  @ApiProperty()
  @IsUUID()
  serviceCodeId: string;

  @ApiProperty({ enum: ['face_to_face', 'virtual', 'phone'] })
  @IsString()
  mode: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  sessionsIncluded: number;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  ppuAvailable?: boolean;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  ppuRate?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  serviceType?: string;
}
