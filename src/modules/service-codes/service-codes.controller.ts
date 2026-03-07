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
import { CreateServiceCodeDto, UpdateServiceCodeDto } from './dto';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { PaginationDto } from '@/common/dto';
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
  @ApiOperation({ summary: 'Get all service codes' })
  findAll(@Query() pagination: PaginationDto) {
    return this.serviceCodesService.findAll(pagination.page, pagination.limit);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
  )
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get service code by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.serviceCodesService.findById(id);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create service code' })
  create(@Body() dto: CreateServiceCodeDto, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update service code' })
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
  @ApiOperation({ summary: 'Archive service code' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.serviceCodesService.softDelete(id, actorId);
  }
}
