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
import { ReferenceDataService } from './reference-data.service';
import { CreateReferenceItemDto, UpdateReferenceItemDto, ReorderReferenceItemsDto } from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { AdminPaginationDto } from '@/common/dto';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Reference Data')
@ApiBearerAuth()
@Controller('reference-data')
@UseGuards(PermissionGuard)
export class ReferenceDataController {
  constructor(private readonly referenceDataService: ReferenceDataService) {}

  /**
   * Public (any authenticated user) — used by form dropdowns.
   * Returns only active items, ordered by sort_order ASC, label ASC.
   */
  @Get('category/:category')
  @Roles() // any authenticated user — no role restriction
  @ApiOperation({ summary: 'Get active reference items by category' })
  findByCategory(@Param('category') category: string) {
    return this.referenceDataService.findByCategory(category);
  }

  /**
   * Admin — paginated list of all items for the management UI.
   * MUST be declared before :id to avoid route conflicts.
   */
  @Get()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'List all reference items (paginated)' })
  findAll(@Query() pagination: AdminPaginationDto) {
    return this.referenceDataService.findAll(pagination.page, pagination.limit);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create a reference item' })
  create(@Body() dto: CreateReferenceItemDto, @CurrentUser('sub') actorId: string) {
    return this.referenceDataService.create(dto, actorId);
  }

  /**
   * Bulk sort-order update — MUST be declared before PATCH :id to avoid
   * NestJS/Fastify treating the literal string "reorder" as a UUID param.
   */
  @Patch('reorder')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Bulk update sort order for reference items' })
  reorder(@Body() dto: ReorderReferenceItemsDto, @CurrentUser('sub') actorId: string) {
    return this.referenceDataService.reorder(dto.items, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update a reference item' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateReferenceItemDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.referenceDataService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive (soft-delete) a reference item' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.referenceDataService.softDelete(id, actorId);
  }
}
