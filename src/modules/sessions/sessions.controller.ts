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
import {
  CreateSessionDto,
  UpdateSessionDto,
  CompleteSessionDto,
  RecordAttendanceDto,
  AssignProviderDto,
} from './dto';
import { Roles, RequirePermission } from '@/common/decorators';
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'create')
  @ApiOperation({ summary: 'Create new session' })
  async create(@Body() dto: CreateSessionDto, @CurrentUser('sub') actorId: string) {
    return this.sessionsService.create(dto, actorId);
  }

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
  @ApiOperation({ summary: 'Get all sessions (paginated)' })
  @ApiPaginated(Session)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findAll(page, limit);
  }

  @Get('unscheduled')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
  @ApiOperation({ summary: 'Get unassigned sessions' })
  @ApiPaginated(Session)
  async findUnscheduled(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    return this.sessionsService.findUnscheduled(page, limit);
  }

  @Get('case/:caseId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
  @ApiOperation({ summary: 'Check session limit for a case' })
  async checkSessionLimit(@Param('caseId', ParseUuidPipe) caseId: string) {
    return this.sessionsService.checkSessionLimit(caseId);
  }

  @Get('provider/:providerId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
  @ApiOperation({ summary: 'Get provider schedule for date range' })
  async getProviderSchedule(
    @Param('providerId', ParseUuidPipe) providerId: string,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.sessionsService.getProviderSchedule(providerId, start, end);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'read')
  @ApiOperation({ summary: 'Get session by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.sessionsService.findById(id);
  }

  @Patch(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'update')
  @ApiOperation({ summary: 'Update session' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.update(id, dto, actorId);
  }

  @Patch(':id/complete')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'update')
  @ApiOperation({ summary: 'Complete session (increments contract sessionsUsed)' })
  async complete(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CompleteSessionDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.complete(id, dto, actorId);
  }

  @Patch(':id/attendance')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'update')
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'update')
  @ApiOperation({ summary: 'Assign provider to session' })
  async assignProvider(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: AssignProviderDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.sessionsService.assignProvider(
      id,
      dto.providerId,
      dto.scheduledAt || null,
      actorId,
    );
  }

  @Delete(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'TrainingServices_Manager',
    'TrainingServices_Staff',
  )
  @RequirePermission('scheduler_portal', 'delete')
  @ApiOperation({ summary: 'Soft delete session' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.sessionsService.softDelete(id, actorId);
    return { message: 'Session deleted successfully' };
  }
}
