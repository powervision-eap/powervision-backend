import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateCustomFieldDto } from './create-custom-field.dto';

/**
 * accountId, formTarget, and fieldKey are immutable after creation.
 */
export class UpdateCustomFieldDto extends PartialType(
  OmitType(CreateCustomFieldDto, ['accountId', 'formTarget'] as const),
) {}
