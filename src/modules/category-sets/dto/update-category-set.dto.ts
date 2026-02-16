import { PartialType } from '@nestjs/swagger';
import { CreateCategorySetDto } from './create-category-set.dto';

export class UpdateCategorySetDto extends PartialType(CreateCategorySetDto) {}
