import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { PermissionGuard } from '@/common/guards';
import { RolesService } from './roles.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';

@ApiTags('Roles')
@Controller('roles')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'List all roles' })
  findAll() {
    return this.rolesService.findAll();
  }

  @Get(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @ApiOperation({ summary: 'Get role by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.findById(id);
  }

  @Get(':id/user-count')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get count of users assigned to role' })
  async getUserCount(@Param('id', ParseUUIDPipe) id: string) {
    const count = await this.rolesService.getUserCount(id);
    return { count };
  }

  @Post()
  @Roles('Super_Admin')
  @ApiOperation({ summary: 'Create role (Super_Admin only)' })
  create(@Body() dto: CreateRoleDto, @CurrentUser('sub') actorId: string) {
    return this.rolesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin')
  @ApiOperation({ summary: 'Update role (Super_Admin only)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('Super_Admin')
  @ApiOperation({ summary: 'Delete role (Super_Admin only)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.rolesService.remove(id, actorId);
  }

  @Get(':id/permissions')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get role permissions' })
  getPermissions(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.getPermissions(id);
  }

  @Post(':id/permissions')
  @Roles('Super_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Set role permissions (Super_Admin only)' })
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPermissionsDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.setPermissions(id, dto, actorId);
  }
}
