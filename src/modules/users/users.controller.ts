import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto, UpdateUserDto, ListUsersDto } from './dto';
import { Roles, CurrentUser } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles('super_admin')
  @ApiOperation({ summary: 'Create user (super_admin only)' })
  create(@Body() dto: CreateUserDto, @CurrentUser('sub') actorId: string) {
    return this.usersService.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get all users' })
  findAll(@Query() query: ListUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @Roles('admin', 'manager', 'super_admin')
  @ApiOperation({ summary: 'Get user by ID' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.usersService.findById(id);
  }

  @Patch(':id')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Update user (super_admin only)' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.usersService.update(id, dto, actorId);
  }

  @Post(':id/unlock')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Unlock a locked user account (super_admin only)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  unlock(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.usersService.unlock(id, actorId);
  }

  @Delete(':id')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Delete user (super_admin only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.usersService.softDelete(id, actorId);
  }
}
