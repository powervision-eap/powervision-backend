import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { RolesService } from './roles.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';

@ApiTags('Roles')
@Controller('roles')
@ApiBearerAuth()
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'List all roles' })
  findAll() {
    return this.rolesService.findAll();
  }

  @Get(':id')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get role by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.findById(id);
  }

  @Get(':id/user-count')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get count of users assigned to role' })
  async getUserCount(@Param('id', ParseUUIDPipe) id: string) {
    const count = await this.rolesService.getUserCount(id);
    return { count };
  }

  @Post()
  @RequirePermission('user_role_security', 'create')
  @ApiOperation({ summary: 'Create role' })
  create(@Body() dto: CreateRoleDto, @CurrentUser('sub') actorId: string) {
    return this.rolesService.create(dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Update role' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @RequirePermission('user_role_security', 'delete')
  @ApiOperation({ summary: 'Delete role' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.rolesService.remove(id, actorId);
  }

  /**
   * Returns the permissions for the currently authenticated user's own role.
   * No admin access required — every logged-in user must be able to call this
   * so the frontend can load canNavigate/canRead/… flags at login time.
   *
   * No @RequirePermission here intentionally. The PermissionGuard passes when
   * no permission metadata is set, so any JWT-authenticated user can reach this
   * endpoint. @Public() is NOT used because we still need JWT auth to extract
   * the caller's roleId via @CurrentUser('roleId').
   *
   * IMPORTANT: This route must be declared BEFORE `GET :id/permissions` so that
   * the literal path "my-permissions" is not matched as a UUID param.
   */
  @Get('my-permissions')
  @ApiOperation({ summary: "Get permissions for the current user's own role" })
  getMyPermissions(@CurrentUser('roleId') roleId: string | null | undefined) {
    if (!roleId) {
      // User has no roleId (legacy account) — return empty list so the
      // frontend falls back gracefully rather than receiving a 403.
      return { data: [] };
    }
    return this.rolesService.getPermissions(roleId);
  }

  @Get(':id/permissions')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get role permissions (admin only)' })
  getPermissions(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.getPermissions(id);
  }

  @Post(':id/permissions')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Set role permissions' })
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPermissionsDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.rolesService.setPermissions(id, dto, actorId);
  }
}
