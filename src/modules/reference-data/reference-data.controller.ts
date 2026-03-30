import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { ReferenceDataService } from './reference-data.service';
import { CreateReferenceItemDto, UpdateReferenceItemDto, ReorderReferenceItemsDto } from './dto';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { AdminPaginationDto } from '@/common/dto';

@ApiTags('Reference Data')
@ApiBearerAuth()
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceDataService: ReferenceDataService) {}

  /**
   * Public (any authenticated user) — used by form dropdowns.
   * Returns only active items, ordered by sort_order ASC, label ASC.
   * No @RequirePermission — PermissionGuard passes when no permission metadata is set.
   */
  @Get('category/:category')
  @ApiOperation({ summary: 'Get active reference items by category' })
  @ApiQuery({
    name: 'accountId',
    required: false,
    type: String,
    description:
      'Optional account UUID.  When provided, returns account-scoped + global items merged ' +
      'so that per-account form dropdowns show both custom and platform values.',
  })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description:
      'When true, returns both active and inactive items. ' +
      'Used by the custom-fields management UI. Defaults to false.',
  })
  findByCategory(
    @Param('category') category: string,
    @Query('accountId') accountId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.referenceDataService.findByCategory(
      category,
      accountId,
      includeInactive === 'true',
    );
  }

  /**
   * Admin — paginated list of all items for the management UI.
   * MUST be declared before :id to avoid route conflicts.
   */
  @Get()
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'List all reference items (paginated)' })
  findAll(@Query() pagination: AdminPaginationDto) {
    return this.referenceDataService.findAll(pagination.page, pagination.limit);
  }

  @Post()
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
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Bulk update sort order for reference items' })
  reorder(@Body() dto: ReorderReferenceItemsDto, @CurrentUser('sub') actorId: string) {
    return this.referenceDataService.reorder(dto.items, actorId);
  }

  @Patch(':id')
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
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive (soft-delete) a reference item' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.referenceDataService.softDelete(id, actorId);
  }
}
