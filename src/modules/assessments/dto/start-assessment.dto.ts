import { IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartAssessmentDto {
  @ApiProperty({ description: 'Assessment template ID' })
  @IsString()
  templateId: string;

  @ApiProperty({ description: 'Employee taking the assessment' })
  @IsString()
  employeeId: string;

  @ApiPropertyOptional({ description: 'Associated case ID' })
  @IsString()
  @IsOptional()
  caseId?: string;
}
