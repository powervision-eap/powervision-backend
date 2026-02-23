import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Roles, CurrentUser } from '@/common/decorators';
import { RolesService } from './roles.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';

@ApiTags('Roles')
@Controller('roles')
@ApiBearerAuth()
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Roles('super_admin', 'admin')
  @ApiOperation({ summary: 'List all roles' })
  findAll() {
    return this.rolesService.findAll();
  }

  @Get(':id')
  @Roles('super_admin', 'admin')
  @ApiOperation({ summary: 'Get role by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.findById(id);
  }

  @Post()
  @Roles('super_admin')
  @ApiOperation({ summary: 'Create role (super_admin only)' })
  create(@Body() dto: CreateRoleDto, @CurrentUser('sub') actorId: string) {
    return this.rolesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Update role (super_admin only)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Delete role (super_admin only)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.rolesService.remove(id, actorId);
  }

  @Get(':id/permissions')
  @Roles('super_admin', 'admin')
  @ApiOperation({ summary: 'Get role permissions' })
  getPermissions(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.getPermissions(id);
  }

  @Post(':id/permissions')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Set role permissions (super_admin only)' })
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPermissionsDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.setPermissions(id, dto, actorId);
  }
}
