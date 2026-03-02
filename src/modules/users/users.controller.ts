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
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto, UpdateUserDto, ListUsersDto } from './dto';
import { Roles, CurrentUser, RequirePermission, NoCache } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(PermissionGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  // NOTE: RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. This @Roles() is a minimum-privilege
  // annotation; see roles.guard.ts for the adminAccess bypass.
  // TODO(sprint-8): add service-layer adminAccess check so non-Super_Admin
  // admin roles are explicitly validated at the service boundary — track in Linear.
  @Roles('Super_Admin')
  @RequirePermission('user_role_security', 'create')
  @ApiOperation({ summary: 'Create user (Super_Admin only)' })
  create(@Body() dto: CreateUserDto, @CurrentUser('sub') actorId: string) {
    return this.usersService.create(dto, actorId);
  }

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('user_role_security', 'read')
  @NoCache() // paginated + filtered — cache key varies by query params, manual invalidation is unreliable
  @ApiOperation({ summary: 'Get all users' })
  findAll(@Query() query: ListUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('user_role_security', 'read')
  @NoCache() // user-specific — same concern as /auth/profile
  @ApiOperation({ summary: 'Get user by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.usersService.findById(id);
  }

  @Patch(':id')
  // NOTE: RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. This @Roles() is a minimum-privilege
  // annotation; see roles.guard.ts for the adminAccess bypass.
  // TODO(sprint-8): add service-layer adminAccess check — track in Linear.
  @Roles('Super_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Update user (Super_Admin only)' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.usersService.update(id, dto, actorId);
  }

  @Post(':id/unlock')
  // NOTE: RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. This @Roles() is a minimum-privilege
  // annotation; see roles.guard.ts for the adminAccess bypass.
  // TODO(sprint-8): add service-layer adminAccess check — track in Linear.
  @Roles('Super_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Unlock a locked user account (Super_Admin only)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  unlock(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.usersService.unlock(id, actorId);
  }

  @Delete(':id')
  // NOTE: RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. This @Roles() is a minimum-privilege
  // annotation; see roles.guard.ts for the adminAccess bypass.
  // TODO(sprint-8): add service-layer adminAccess check — track in Linear.
  @Roles('Super_Admin')
  @RequirePermission('user_role_security', 'delete')
  @ApiOperation({ summary: 'Delete user (Super_Admin only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.usersService.softDelete(id, actorId);
  }
}
