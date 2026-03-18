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
import { CriticalCasesService } from './critical-cases.service';
import {
  CreateCriticalCaseDto,
  UpdateCriticalCaseDto,
  CreateRiskFactorDto,
  CreateSafetyPlanDto,
  NotifyCriticalCaseDto,
  ReviewCriticalCaseDto,
  ResolveCriticalCaseDto,
} from './dto';
import { Roles, RequirePermission } from '@/common/decorators';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { CriticalCase } from '@/database/entities';

@ApiTags('Critical Cases')
@ApiBearerAuth()
@Controller('critical-cases')
export class CriticalCasesController {
  constructor(private readonly criticalCasesService: CriticalCasesService) {}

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
  )
  @RequirePermission('critical_case', 'create')
  @ApiOperation({ summary: 'Create critical case screening' })
  async create(@Body() dto: CreateCriticalCaseDto, @CurrentUser('sub') actorId: string) {
    return this.criticalCasesService.create(dto, actorId);
  }

  @Get()
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get all critical cases (paginated)' })
  @ApiPaginated(CriticalCase)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<CriticalCase>> {
    return this.criticalCasesService.findAll(page, limit);
  }

  @Get('dashboard')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get critical cases dashboard stats' })
  async getDashboard() {
    return this.criticalCasesService.getDashboard();
  }

  @Get('risk/:riskLevel')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get critical cases by risk level (paginated)' })
  @ApiPaginated(CriticalCase)
  async findByRiskLevel(
    @Param('riskLevel') riskLevel: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<CriticalCase>> {
    return this.criticalCasesService.findByRiskLevel(riskLevel, page, limit);
  }

  @Get('case/:caseId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get critical cases by case ID' })
  async findByCase(@Param('caseId', ParseUuidPipe) caseId: string) {
    return this.criticalCasesService.findByCaseId(caseId);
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
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get critical case by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.criticalCasesService.findById(id);
  }

  @Get(':id/risk-factors')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get risk/protective factors for a critical case' })
  async getRiskFactors(@Param('id', ParseUuidPipe) id: string) {
    return this.criticalCasesService.getRiskFactors(id);
  }

  @Post(':id/risk-factors')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'create')
  @ApiOperation({ summary: 'Add a risk or protective factor' })
  async addRiskFactor(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateRiskFactorDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.addRiskFactor(id, dto, actorId);
  }

  @Get(':id/safety-plan')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'read')
  @ApiOperation({ summary: 'Get safety plan for a critical case' })
  async getSafetyPlan(@Param('id', ParseUuidPipe) id: string) {
    return this.criticalCasesService.getSafetyPlan(id);
  }

  @Post(':id/safety-plan')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'create')
  @ApiOperation({ summary: 'Create safety plan for a critical case' })
  async createSafetyPlan(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateSafetyPlanDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.createSafetyPlan(id, dto, actorId);
  }

  @Post(':id/notify')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'update')
  @ApiOperation({ summary: 'Send notification for a critical case' })
  async notify(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: NotifyCriticalCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.notify(id, dto.recipients, actorId);
  }

  @Patch(':id/review')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'update')
  @ApiOperation({ summary: 'Mark critical case as reviewed' })
  async review(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: ReviewCriticalCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.review(id, dto.resolutionNotes || null, actorId);
  }

  @Patch(':id/resolve')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'EAPIntakeSupport_Manager',
    'EAPIntakeSupport_Staff',
  )
  @RequirePermission('critical_case', 'update')
  @ApiOperation({ summary: 'Resolve a critical case' })
  async resolve(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: ResolveCriticalCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.resolve(id, dto.resolutionNotes, actorId);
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
  )
  @RequirePermission('critical_case', 'update')
  @ApiOperation({ summary: 'Update critical case' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateCriticalCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.criticalCasesService.update(id, dto, actorId);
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
  )
  @RequirePermission('critical_case', 'delete')
  @ApiOperation({ summary: 'Soft delete critical case' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.criticalCasesService.softDelete(id, actorId);
    return { message: 'Critical case deleted successfully' };
  }
}
