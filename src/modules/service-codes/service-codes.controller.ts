import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ServiceCodesService } from './service-codes.service';
import { CreateServiceCodeDto, UpdateServiceCodeDto, ServiceCodesQueryDto } from './dto';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';

@ApiTags('Service Codes')
@ApiBearerAuth()
@Controller('service-codes')
export class ServiceCodesController {
  constructor(private readonly serviceCodesService: ServiceCodesService) {}

  /**
   * Any authenticated user — service codes are reference/lookup data used by
   * form dropdowns across many modules (contracts, providers, program scope).
   * Follows the same pattern as GET /reference-data/category/:category.
   * No @RequirePermission — PermissionGuard passes when no metadata is set.
   */
  @Get()
  @ApiOperation({ summary: 'List all service types' })
  findAll(@Query() query: ServiceCodesQueryDto) {
    const categories = query.categories
      ? query.categories
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : undefined;
    return this.serviceCodesService.findAll(query.page, query.limit, query.search, categories);
  }

  /** Any authenticated user — needed to resolve service type names in views. */
  @Get(':id')
  @ApiOperation({ summary: 'Get service type by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.serviceCodesService.findById(id);
  }

  @Post()
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create service type' })
  create(@Body() dto: CreateServiceCodeDto, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.create(dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update service type' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateServiceCodeDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.serviceCodesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive service type' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.softDelete(id, actorId);
  }
}
