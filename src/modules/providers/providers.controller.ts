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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ProvidersService } from './providers.service';
import { CreateProviderDto, UpdateProviderDto } from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { NoCache } from '@/common/decorators/no-cache.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PermissionGuard } from '@/common/guards/permission.guard';
import { PaginatedResponseDto } from '@/common/dto';
import { Provider } from '@/database/entities';

@ApiTags('Providers')
@ApiBearerAuth()
@Controller('providers')
@UseGuards(PermissionGuard)
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Post()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
  @RequirePermission('provider_portal', 'create')
  @ApiOperation({ summary: 'Create new provider' })
  async create(@Body() dto: CreateProviderDto, @CurrentUser('sub') actorId: string) {
    return this.providersService.create(dto, actorId);
  }

  @Get()
  @NoCache()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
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

  @Get('active')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get active providers (paginated)' })
  @ApiPaginated(Provider)
  async findActive(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Provider>> {
    return this.providersService.findActive(page, limit);
  }

  @Get('user/:userId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get provider by user ID' })
  async findByUser(@Param('userId', ParseUuidPipe) userId: string) {
    return this.providersService.findByUserId(userId);
  }

  @Get(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
  @RequirePermission('provider_portal', 'read')
  @ApiOperation({ summary: 'Get provider by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.providersService.findById(id);
  }

  @Patch(':id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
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
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
    'Accounting_Manager',
  )
  @RequirePermission('provider_portal', 'delete')
  @ApiOperation({ summary: 'Soft delete provider' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.providersService.softDelete(id, actorId);
    return { message: 'Provider deleted successfully' };
  }
}
