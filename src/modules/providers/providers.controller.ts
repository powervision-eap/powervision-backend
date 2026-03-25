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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ProvidersService } from './providers.service';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateProviderAvailabilityDto,
  UpdateProviderAvailabilityDto,
  CreateServiceAssignmentDto,
} from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { NoCache } from '@/common/decorators/no-cache.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { Provider } from '@/database/entities';
import { OutlookService } from '@/integrations/outlook/outlook.service';

@ApiTags('Providers')
@ApiBearerAuth()
@Controller('providers')
export class ProvidersController {
  constructor(
    private readonly providersService: ProvidersService,
    private readonly outlookService: OutlookService,
  ) {}

  @Post()
  @RequirePermission('provider_portal', 'create')
  @ApiOperation({ summary: 'Create new provider' })
  async create(@Body() dto: CreateProviderDto, @CurrentUser('sub') actorId: string) {
    return this.providersService.create(dto, actorId);
  }

  @Get()
  @NoCache()
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get all providers (paginated)' })
  @ApiQuery({
    name: 'specialization',
    required: false,
    description: 'Filter by specialization value key',
    example: 'grief_counseling',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Full-text search across firstName, lastName, email, licenseNumber',
  })
  @ApiQuery({
    name: 'language',
    required: false,
    description: 'Filter by language value key (e.g. en, fil, ceb)',
    example: 'fil',
  })
  @ApiPaginated(Provider)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
    @Query('specialization') specialization?: string,
    @Query('search') search?: string,
    @Query('language') language?: string,
  ): Promise<PaginatedResponseDto<Provider>> {
    return this.providersService.findAll(page, limit, specialization, search, language);
  }

  /**
   * Autocomplete suggestions — lightweight, active-only, max 8 results.
   * MUST be declared before :id to avoid NestJS treating "suggest" as a UUID.
   */
  @Get('suggest')
  @NoCache()
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Autocomplete provider suggestions (max 8)' })
  @ApiQuery({ name: 'q', required: true, description: 'Search term (min 2 chars)' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 8, max 20)' })
  async suggest(
    @Query('q') q = '',
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 8,
  ) {
    return this.providersService.suggest(q, Math.min(limit, 20));
  }

  /**
   * Any authenticated user — active provider list is used as a lookup
   * dropdown on scheduling, hotline quick-booking, and other cross-module pages.
   * No @RequirePermission — follows reference-data pattern.
   */
  @Get('active')
  @ApiOperation({ summary: 'Get active providers (paginated)' })
  @ApiPaginated(Provider)
  async findActive(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Provider>> {
    return this.providersService.findActive(page, limit);
  }

  @Get('user/:userId')
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get provider by user ID' })
  async findByUser(@Param('userId', ParseUuidPipe) userId: string) {
    return this.providersService.findByUserId(userId);
  }

  @Get(':id/calendar')
  @NoCache()
  @RequirePermission('counselor_availability', 'read')
  @ApiOperation({ summary: 'Get Outlook calendar events for a provider' })
  @ApiQuery({ name: 'start', required: true, description: 'ISO start date' })
  @ApiQuery({ name: 'end', required: true, description: 'ISO end date' })
  async getCalendar(
    @Param('id', ParseUuidPipe) id: string,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    const provider = await this.providersService.findById(id);
    return this.outlookService.getProviderCalendar(provider.email, new Date(start), new Date(end));
  }

  @Get(':id')
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get provider by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.providersService.findById(id);
  }

  @Patch(':id')
  @RequirePermission('provider_portal', 'update')
  @ApiOperation({ summary: 'Update provider' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProviderDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.providersService.update(id, dto, actorId);
  }

  @Delete(':id')
  @RequirePermission('provider_portal', 'delete')
  @ApiOperation({ summary: 'Soft delete provider' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.providersService.softDelete(id, actorId);
    return { message: 'Provider deleted successfully' };
  }

  // --- Availability endpoints ---

  @Get(':id/available-slots')
  @NoCache()
  @RequirePermission('counselor_availability', 'read')
  @ApiOperation({ summary: 'Get available booking slots for a provider on a specific date' })
  @ApiQuery({
    name: 'date',
    required: true,
    description: 'ISO date (YYYY-MM-DD)',
    example: '2026-04-01',
  })
  async getAvailableSlots(@Param('id', ParseUuidPipe) id: string, @Query('date') date: string) {
    return this.providersService.getAvailableSlots(id, date);
  }

  @Get(':id/availabilities')
  @NoCache()
  @RequirePermission('counselor_availability', 'read')
  @ApiOperation({ summary: 'Get availability slots for a provider' })
  async getAvailabilities(@Param('id', ParseUuidPipe) id: string) {
    return this.providersService.getAvailabilities(id);
  }

  @Post(':id/availabilities')
  @RequirePermission('counselor_availability', 'create')
  @ApiOperation({ summary: 'Add an availability slot for a provider' })
  async createAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateProviderAvailabilityDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.providersService.createAvailability(id, dto, actorId);
  }

  @Patch('availabilities/:id')
  @RequirePermission('counselor_availability', 'update')
  @ApiOperation({ summary: 'Update an availability slot' })
  async updateAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProviderAvailabilityDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.providersService.updateAvailability(id, dto, actorId);
  }

  @Delete('availabilities/:id')
  @RequirePermission('counselor_availability', 'delete')
  @ApiOperation({ summary: 'Delete an availability slot (soft)' })
  async deleteAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.providersService.deleteAvailability(id, actorId);
    return { message: 'Availability slot removed' };
  }

  // --- Service Assignment endpoints ---

  @Get(':id/service-assignments')
  @NoCache()
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get service assignments for a provider' })
  async getServiceAssignments(@Param('id', ParseUuidPipe) id: string) {
    return this.providersService.getServiceAssignments(id);
  }

  @Post('service-assignments')
  @RequirePermission('provider_portal', 'create')
  @ApiOperation({ summary: 'Create a service assignment' })
  async createServiceAssignment(
    @Body() dto: CreateServiceAssignmentDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.providersService.createServiceAssignment(dto, actorId);
  }

  @Delete('service-assignments/:id')
  @RequirePermission('provider_portal', 'delete')
  @ApiOperation({ summary: 'Delete a service assignment (soft)' })
  async deleteServiceAssignment(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.providersService.deleteServiceAssignment(id, actorId);
    return { message: 'Service assignment removed' };
  }
}
