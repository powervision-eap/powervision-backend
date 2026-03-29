import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto, UpdateUserDto, ListUsersDto } from './dto';
import { CurrentUser, RequirePermission, NoCache } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';
import { OutlookService } from '@/integrations/outlook/outlook.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly outlookService: OutlookService,
  ) {}

  @Post()
  @RequirePermission('user_role_security', 'create')
  @ApiOperation({
    summary: 'Create user (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  async create(@Body() dto: CreateUserDto, @CurrentUser('sub') actorId: string) {
    await this.usersService.validateAdminAccess(actorId);
    return this.usersService.create(dto, actorId);
  }

  @Get()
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

  /**
   * Any authenticated user — used by provider edit page to resolve the
   * linked user account (name, email). Roles with provider_portal access
   * don't necessarily have user_role_security.
   * No @RequirePermission — follows reference-data pattern.
   */
  @Get(':id/calendar')
  @NoCache()
  @ApiOperation({
    summary:
      'Get Outlook calendar events for the requesting user (self-only; admins can fetch any user)',
  })
  @ApiQuery({ name: 'start', required: true, description: 'ISO start date' })
  @ApiQuery({ name: 'end', required: true, description: 'ISO end date' })
  async getCalendar(
    @Param('id') id: string,
    @Query('start') start: string,
    @Query('end') end: string,
    @CurrentUser('sub') actorId: string,
    @CurrentUser('role') actorRole: string,
  ) {
    // Self-only access: any authenticated user can fetch their own calendar.
    // Admins (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)
    // can fetch any user's calendar (e.g. for support/debugging).
    const ADMIN_ROLES = ['Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin'];
    const isAdmin = ADMIN_ROLES.includes(actorRole);

    if (id !== actorId && !isAdmin) {
      throw new ForbiddenException('You can only view your own calendar');
    }

    const user = await this.usersService.findById(id);
    return this.outlookService.getProviderCalendar(user.email, new Date(start), new Date(end));
  }

  @Get(':id')
  @NoCache() // user-specific — same concern as /auth/profile
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get user by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.usersService.findById(id);
  }

  @Patch(':id')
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
  @RequirePermission('user_role_security', 'delete')
  @ApiOperation({
    summary: 'Delete user (Super_Admin, InformationSystems_Admin, SystemsMaintenance_Admin)',
  })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.usersService.validateAdminAccess(actorId);
    return this.usersService.softDelete(id, actorId);
  }
}
