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
import { ServiceCodesService } from './service-codes.service';
import { CreateServiceCodeDto, UpdateServiceCodeDto, ServiceCodesQueryDto } from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Service Codes')
@ApiBearerAuth()
@Controller('service-codes')
@UseGuards(PermissionGuard)
export class ServiceCodesController {
  constructor(private readonly serviceCodesService: ServiceCodesService) {}

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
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

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get service type by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.serviceCodesService.findById(id);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create service type' })
  create(@Body() dto: CreateServiceCodeDto, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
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
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Archive service type' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.softDelete(id, actorId);
  }
}
