import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

class AnswerDto {
  @ApiProperty()
  questionId: number;

  @ApiProperty()
  value: number;
}

export class SaveProgressDto {
  @ApiProperty({ type: [AnswerDto], description: 'Partial answers saved so far' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers: AnswerDto[];
}
