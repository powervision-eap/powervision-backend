import { IsInt, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateSessionTimeoutDto {
  @ApiProperty({
    minimum: 5,
    maximum: 60,
    example: 15,
    description: 'Inactivity timeout in minutes for Admin roles',
  })
  @IsInt()
  @Min(5)
  @Max(60)
  adminTimeoutMinutes: number;

  @ApiProperty({
    minimum: 5,
    maximum: 60,
    example: 30,
    description: 'Inactivity timeout in minutes for all other roles',
  })
  @IsInt()
  @Min(5)
  @Max(60)
  defaultTimeoutMinutes: number;
}
