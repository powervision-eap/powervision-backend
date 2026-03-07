import { PartialType } from '@nestjs/swagger';
import { CreateProgramScopeDto } from './create-program-scope.dto';
export class UpdateProgramScopeDto extends PartialType(CreateProgramScopeDto) {}
