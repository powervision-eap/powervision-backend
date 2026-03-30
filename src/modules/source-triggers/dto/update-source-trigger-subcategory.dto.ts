import { PartialType } from '@nestjs/swagger';
import { CreateSourceTriggerSubcategoryDto } from './create-source-trigger-subcategory.dto';

export class UpdateSourceTriggerSubcategoryDto extends PartialType(
  CreateSourceTriggerSubcategoryDto,
) {}
