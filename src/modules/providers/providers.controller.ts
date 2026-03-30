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
  DefaultValuePipe,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ProvidersService } from './providers.service';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateProviderAvailabilityDto,
  UpdateProviderAvailabilityDto,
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

  /**
   * Check if the current user is a provider and return their provider record ID.
   * Returns null for non-provider (admin/staff) users who have full access.
   */
  private async getProviderScope(actorId: string): Promise<string | null> {
    const provider = await this.providersService.findByUserId(actorId);
    return provider?.id ?? null;
  }

  /**
   * Assert the current user (if provider-scoped) owns the requested provider record.
   * Admin/staff users (no linked provider) pass through without restriction.
   */
  private async assertProviderOwnership(actorId: string, providerId: string): Promise<void> {
    const scopedProviderId = await this.getProviderScope(actorId);
    if (scopedProviderId && scopedProviderId !== providerId) {
      throw new ForbiddenException('You can only access your own provider profile.');
    }
  }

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
    @CurrentUser('sub') actorId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
    @Query('specialization') specialization?: string,
    @Query('search') search?: string,
    @Query('language') language?: string,
  ): Promise<PaginatedResponseDto<Provider>> {
    // Provider-scoped users: return only their own record
    const scopedProviderId = await this.getProviderScope(actorId);
    if (scopedProviderId) {
      const provider = await this.providersService.findById(scopedProviderId);
      return new PaginatedResponseDto([provider], 1, 1, limit);
    }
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
    @CurrentUser('sub') actorId: string,
  ) {
    await this.assertProviderOwnership(actorId, id);
    const provider = await this.providersService.findById(id);
    return this.outlookService.getProviderCalendar(provider.email, new Date(start), new Date(end));
  }

  @Get(':id')
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get provider by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.assertProviderOwnership(actorId, id);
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
    await this.assertProviderOwnership(actorId, id);
    return this.providersService.update(id, dto, actorId);
  }

  @Delete(':id')
  @RequirePermission('provider_portal', 'delete')
  @ApiOperation({ summary: 'Soft delete provider' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.assertProviderOwnership(actorId, id);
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
  async getAvailableSlots(
    @Param('id', ParseUuidPipe) id: string,
    @Query('date') date: string,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.assertProviderOwnership(actorId, id);
    return this.providersService.getAvailableSlots(id, date);
  }

  @Get(':id/availabilities')
  @NoCache()
  @RequirePermission('counselor_availability', 'read')
  @ApiOperation({ summary: 'Get availability slots for a provider' })
  async getAvailabilities(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.assertProviderOwnership(actorId, id);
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
    await this.assertProviderOwnership(actorId, id);
    return this.providersService.createAvailability(id, dto, actorId);
  }

  @Post(':id/availabilities/populate-recurring')
  @RequirePermission('counselor_availability', 'create')
  @ApiOperation({ summary: 'Auto-populate recurring availability for the next N months' })
  async populateRecurringAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @Query('months', new DefaultValuePipe(2), ParseIntPipe) months: number,
    @CurrentUser('sub') actorId: string,
  ) {
    if (months < 1 || months > 6) {
      throw new BadRequestException('months must be between 1 and 6');
    }
    await this.assertProviderOwnership(actorId, id);
    const result = await this.providersService.populateAvailabilityForNextMonths(
      id,
      months,
      actorId,
    );
    // Return result directly — TransformInterceptor wraps to { data: { created: N } }
    // Returning { data: result, message } would double-wrap to { data: { data: ..., message } }
    return result;
  }

  @Patch('availabilities/:id')
  @RequirePermission('counselor_availability', 'update')
  @ApiOperation({ summary: 'Update an availability slot' })
  async updateAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProviderAvailabilityDto,
    @CurrentUser('sub') actorId: string,
  ) {
    const slotProviderId = await this.providersService.getAvailabilityProviderId(id);
    await this.assertProviderOwnership(actorId, slotProviderId);
    return this.providersService.updateAvailability(id, dto, actorId);
  }

  @Delete('availabilities/:id')
  @RequirePermission('counselor_availability', 'delete')
  @ApiOperation({ summary: 'Delete an availability slot (soft)' })
  async deleteAvailability(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    const slotProviderId = await this.providersService.getAvailabilityProviderId(id);
    await this.assertProviderOwnership(actorId, slotProviderId);
    await this.providersService.deleteAvailability(id, actorId);
    return { message: 'Availability slot removed' };
  }
}
