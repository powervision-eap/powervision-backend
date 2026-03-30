import { IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateBrandColorDto {
  @ApiProperty({ example: '#12722E' })
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'brandColor must be a valid hex color (e.g. #12722E)' })
  brandColor: string;
}
