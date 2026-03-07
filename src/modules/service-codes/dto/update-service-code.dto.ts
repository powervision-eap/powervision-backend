import { PartialType } from '@nestjs/swagger';
import { CreateServiceCodeDto } from './create-service-code.dto';

export class UpdateServiceCodeDto extends PartialType(CreateServiceCodeDto) {}
