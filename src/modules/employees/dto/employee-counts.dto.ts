import { ApiProperty } from '@nestjs/swagger';

export class EmployeeCountsByStatusDto {
  @ApiProperty({ description: 'Number of active employees', example: 42 })
  active: number;

  @ApiProperty({ description: 'Number of separated employees', example: 5 })
  separated: number;

  @ApiProperty({ description: 'Number of inactive employees', example: 2 })
  inactive: number;

  @ApiProperty({ description: 'Number of pending employees', example: 3 })
  pending: number;

  @ApiProperty({ description: 'Total employee count (all statuses)', example: 52 })
  total: number;
}
