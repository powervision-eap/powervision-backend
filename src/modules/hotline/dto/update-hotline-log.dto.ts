import { PartialType } from '@nestjs/swagger';
import { CreateHotlineLogDto } from './create-hotline-log.dto';

export class UpdateHotlineLogDto extends PartialType(CreateHotlineLogDto) {}
