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
import { ProblemCategoriesService } from './problem-categories.service';
import {
  CreateProblemCategoryDto,
  UpdateProblemCategoryDto,
  CreateProblemSubcategoryDto,
  UpdateProblemSubcategoryDto,
} from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { AdminPaginationDto } from '@/common/dto';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Presenting Problems')
@ApiBearerAuth()
@Controller('problem-categories')
@UseGuards(PermissionGuard)
export class ProblemCategoriesController {
  constructor(private readonly problemCategoriesService: ProblemCategoriesService) {}

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get all primary presenting issues' })
  findAll(@Query() pagination: AdminPaginationDto) {
    return this.problemCategoriesService.findAll(pagination.page, pagination.limit);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get primary presenting issue by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.problemCategoriesService.findById(id);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create primary presenting issue' })
  create(@Body() dto: CreateProblemCategoryDto, @CurrentUser('sub') actorId: string) {
    return this.problemCategoriesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update primary presenting issue' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProblemCategoryDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.problemCategoriesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive primary presenting issue' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.problemCategoriesService.softDelete(id, actorId);
  }

  @Get(':id/subcategories')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get sub-issues for a primary presenting issue' })
  getSubcategories(@Param('id', ParseUuidPipe) id: string) {
    return this.problemCategoriesService.getSubcategories(id);
  }

  @Post(':id/subcategories')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create sub-issue for a primary presenting issue' })
  createSubcategory(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateProblemSubcategoryDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.problemCategoriesService.createSubcategory(id, dto, actorId);
  }

  @Patch('subcategories/:subId')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update primary presenting sub-issue' })
  updateSubcategory(
    @Param('subId', ParseUuidPipe) subId: string,
    @Body() dto: UpdateProblemSubcategoryDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.problemCategoriesService.updateSubcategory(subId, dto, actorId);
  }

  @Delete('subcategories/:subId')
  @HttpCode(204)
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Delete primary presenting sub-issue' })
  deleteSubcategory(
    @Param('subId', ParseUuidPipe) subId: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.problemCategoriesService.deleteSubcategory(subId, actorId);
  }
}
