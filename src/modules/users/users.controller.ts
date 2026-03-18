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
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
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
  // RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. Service-layer adminAccess check
  // provides defense-in-depth validation.
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'create')
  @ApiOperation({
    summary: 'Create user (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  async create(@Body() dto: CreateUserDto, @CurrentUser('sub') actorId: string) {
    await this.usersService.validateAdminAccess(actorId);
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

  /**
   * Narrow user-lookup endpoint for the "Add Provider" form dropdown.
   *
   * Returns only users flagged as isProvider=true who are not yet linked to a
   * provider record. Protected by provider_portal:read so that any role
   * authorised to create providers (e.g. Accounting_Manager) can also populate
   * the dropdown — without granting broad user_role_security access.
   *
   * MUST be declared before GET :id to prevent NestJS treating the literal
   * segment "provider-users" as a UUID param.
   */
  @Get('provider-users')
  @NoCache()
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({
    summary: 'List unlinked provider-flagged users (for the Add Provider dropdown)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Max results (default 100, max 100)',
  })
  findProviderUsers(@Query('limit', new ParseIntPipe({ optional: true })) limit = 100) {
    return this.usersService.findAll({ isProvider: true, unlinked: true, limit });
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
  // RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. Service-layer adminAccess check
  // provides defense-in-depth validation.
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({
    summary: 'Update user (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.usersService.validateAdminAccess(actorId);
    return this.usersService.update(id, dto, actorId);
  }

  @Post(':id/unlock')
  // RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. Service-layer adminAccess check
  // provides defense-in-depth validation.
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({
    summary:
      'Unlock a locked user account (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async unlock(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.usersService.validateAdminAccess(actorId);
    return this.usersService.unlock(id, actorId);
  }

  @Delete(':id')
  // RolesGuard grants access to ANY role with adminAccess=true,
  // not exclusively Super_Admin. Service-layer adminAccess check
  // provides defense-in-depth validation.
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'delete')
  @ApiOperation({
    summary: 'Delete user (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.usersService.validateAdminAccess(actorId);
    return this.usersService.softDelete(id, actorId);
  }
}
