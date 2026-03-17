import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SourceTriggersService } from './source-triggers.service';
import {
  CreateSourceTriggerDto,
  UpdateSourceTriggerDto,
  CreateSourceTriggerSubcategoryDto,
  UpdateSourceTriggerSubcategoryDto,
} from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { AdminPaginationDto } from '@/common/dto';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Source Triggers')
@ApiBearerAuth()
@Controller('source-triggers')
@UseGuards(PermissionGuard)
export class SourceTriggersController {
  constructor(private readonly sourceTriggersService: SourceTriggersService) {}

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get all source/trigger categories' })
  findAll(@Query() pagination: AdminPaginationDto) {
    return this.sourceTriggersService.findAll(pagination.page, pagination.limit);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get source/trigger category by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.sourceTriggersService.findById(id);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create source/trigger category' })
  create(@Body() dto: CreateSourceTriggerDto, @CurrentUser('sub') actorId: string) {
    return this.sourceTriggersService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update source/trigger category' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateSourceTriggerDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sourceTriggersService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive source/trigger category' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.sourceTriggersService.softDelete(id, actorId);
  }

  @Get(':id/subcategories')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get sub-options for a source/trigger category' })
  getSubcategories(@Param('id', ParseUuidPipe) id: string) {
    return this.sourceTriggersService.getSubcategories(id);
  }

  @Post(':id/subcategories')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create sub-option for a source/trigger category' })
  createSubcategory(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateSourceTriggerSubcategoryDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sourceTriggersService.createSubcategory(id, dto, actorId);
  }

  @Patch('subcategories/:subId')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update source/trigger sub-option' })
  updateSubcategory(
    @Param('subId', ParseUuidPipe) subId: string,
    @Body() dto: UpdateSourceTriggerSubcategoryDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sourceTriggersService.updateSubcategory(subId, dto, actorId);
  }

  @Delete('subcategories/:subId')
  @HttpCode(204)
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Delete source/trigger sub-option' })
  deleteSubcategory(
    @Param('subId', ParseUuidPipe) subId: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sourceTriggersService.deleteSubcategory(subId, actorId);
  }
}
