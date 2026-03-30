import { PartialType } from '@nestjs/swagger';
import { CreateProblemSubcategoryDto } from './create-problem-subcategory.dto';

export class UpdateProblemSubcategoryDto extends PartialType(CreateProblemSubcategoryDto) {}
