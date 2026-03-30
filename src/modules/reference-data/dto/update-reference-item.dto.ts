import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateReferenceItemDto } from './create-reference-item.dto';

/**
 * `category` and `value` are the unique composite key — they must not be changed
 * after creation (would silently break existing records that reference the old key).
 * `isSystem` is excluded because allowing it to be cleared via PATCH would let any
 * admin role bypass the system-item guard and then delete seed data that provider
 * records depend on.  The service adds a runtime guard as a second line of defence.
 */
export class UpdateReferenceItemDto extends PartialType(
  OmitType(CreateReferenceItemDto, ['category', 'value', 'isSystem'] as const),
) {}
