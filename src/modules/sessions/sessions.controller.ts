import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SessionsService } from './sessions.service';
import { CreateSessionDto, UpdateSessionDto, CompleteSessionDto, RecordAttendanceDto } from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { Session } from '@/database/entities';

@ApiTags('Sessions')
@ApiBearerAuth()
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post()
  @Roles('admin', 'manager', 'counselor', 'hotline')
  @ApiOperation({ summary: 'Create new session' })
  async create(@Body() dto: CreateSessionDto, @CurrentUser('sub') actorId: string) {
    return this.sessionsService.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get all sessions (paginated)' })
  @ApiPaginated(Session)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findAll(page, limit);
  }

  @Get('unscheduled')
  @Roles('admin', 'manager', 'scheduler')
  @ApiOperation({ summary: 'Get unassigned sessions' })
  @ApiPaginated(Session)
  async findUnscheduled(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findUnscheduled(page, limit);
  }

  @Get('case/:caseId')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get sessions by case (paginated)' })
  @ApiPaginated(Session)
  async findByCase(
    @Param('caseId', ParseUuidPipe) caseId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findByCaseId(caseId, page, limit);
  }

  @Get('case/:caseId/session-limit')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Check session limit for a case' })
  async checkSessionLimit(@Param('caseId', ParseUuidPipe) caseId: string) {
    return this.sessionsService.checkSessionLimit(caseId);
  }

  @Get('provider/:providerId')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get sessions by provider (paginated)' })
  @ApiPaginated(Session)
  async findByProvider(
    @Param('providerId', ParseUuidPipe) providerId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findByProviderId(providerId, page, limit);
  }

  @Get('provider/:providerId/schedule')
  @Roles('admin', 'manager', 'counselor', 'scheduler')
  @ApiOperation({ summary: 'Get provider schedule for date range' })
  async getProviderSchedule(
    @Param('providerId', ParseUuidPipe) providerId: string,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.sessionsService.getProviderSchedule(providerId, start, end);
  }

  @Get(':id')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get session by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.sessionsService.findById(id);
  }

  @Patch(':id')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Update session' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.update(id, dto, actorId);
  }

  @Patch(':id/complete')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Complete session (increments contract sessionsUsed)' })
  async complete(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CompleteSessionDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.complete(id, dto, actorId);
  }

  @Patch(':id/attendance')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({
    summary: 'Record session attendance (completed, no_show, cancelled, rescheduled)',
  })
  async recordAttendance(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: RecordAttendanceDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.recordAttendance(id, dto, actorId);
  }

  @Patch(':id/assign')
  @Roles('admin', 'manager', 'scheduler')
  @ApiOperation({ summary: 'Assign provider to session' })
  async assignProvider(
    @Param('id', ParseUuidPipe) id: string,
    @Body() body: { providerId: string; scheduledAt?: string },
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.assignProvider(
      id,
      body.providerId,
      body.scheduledAt || null,
      actorId,
    );
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Soft delete session' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.sessionsService.softDelete(id, actorId);
    return { message: 'Session deleted successfully' };
  }
}
