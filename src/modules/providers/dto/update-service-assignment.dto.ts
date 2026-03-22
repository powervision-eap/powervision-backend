import { PartialType } from '@nestjs/swagger';
import { CreateServiceAssignmentDto } from './create-service-assignment.dto';

export class UpdateServiceAssignmentDto extends PartialType(CreateServiceAssignmentDto) {}
