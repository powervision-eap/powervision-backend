import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { CategorySetsService } from './category-sets.service';
import { CreateCategorySetDto, UpdateCategorySetDto } from './dto';

@ApiTags('Category Sets')
@Controller('category-sets')
@ApiBearerAuth()
export class CategorySetsController {
  constructor(private readonly categorySetsService: CategorySetsService) {}

  @Get()
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'List all category sets' })
  findAll() {
    return this.categorySetsService.findAll();
  }

  @Get(':id')
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get category set by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.categorySetsService.findById(id);
  }

  @Post()
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create category set' })
  create(@Body() dto: CreateCategorySetDto, @CurrentUser('sub') actorId: string) {
    return this.categorySetsService.create(dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update category set' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategorySetDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.categorySetsService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Delete category set' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.categorySetsService.remove(id, actorId);
  }
}
