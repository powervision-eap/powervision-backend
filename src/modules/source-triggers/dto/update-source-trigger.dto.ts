import { PartialType } from '@nestjs/swagger';
import { CreateSourceTriggerDto } from './create-source-trigger.dto';

export class UpdateSourceTriggerDto extends PartialType(CreateSourceTriggerDto) {}
