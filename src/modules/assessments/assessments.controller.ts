import { Controller, Get, Post, Put, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AssessmentsService } from './assessments.service';
import { SubmitAssessmentDto, StartAssessmentDto, SaveProgressDto } from './dto';
import { Roles, RequirePermission } from '@/common/decorators';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Screenings')
@ApiBearerAuth()
@Controller('assessments')
@UseGuards(PermissionGuard)
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  // --- Templates ---

  @Get('templates')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get all active screening templates' })
  async getTemplates() {
    return this.assessmentsService.getTemplates();
  }

  @Get('templates/:id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get screening template by ID' })
  async getTemplateById(@Param('id', ParseUuidPipe) id: string) {
    return this.assessmentsService.getTemplateById(id);
  }

  // --- Draft Workflow ---

  @Post('responses')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'create')
  @ApiOperation({ summary: 'Start a new screening (creates draft)' })
  async startAssessment(@Body() dto: StartAssessmentDto, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.startAssessment(dto, actorId);
  }

  @Put('responses/:id/progress')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'update')
  @ApiOperation({ summary: 'Save draft progress (partial answers)' })
  async saveProgress(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: SaveProgressDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.assessmentsService.saveProgress(id, dto, actorId);
  }

  @Get('in-progress/:type')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Check for incomplete screening of given type' })
  async getInProgress(@Param('type') type: string, @CurrentUser('sub') employeeId: string) {
    return this.assessmentsService.getInProgress(employeeId, type);
  }

  @Delete('responses/:id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'delete')
  @ApiOperation({ summary: 'Cancel a draft screening (soft delete)' })
  async cancelDraft(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.cancelDraft(id, actorId);
  }

  // --- Submit & Score ---

  @Post('submit')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'create')
  @ApiOperation({ summary: 'Submit and score a screening' })
  async submit(@Body() dto: SubmitAssessmentDto, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.submit(dto, actorId);
  }

  // --- Results ---

  @Get('results/:id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get a specific screening result by ID' })
  async getResultById(@Param('id', ParseUuidPipe) id: string) {
    return this.assessmentsService.getResultById(id);
  }

  @Get('history')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: "Get current user's completed screening history" })
  async getHistory(@CurrentUser('sub') employeeId: string) {
    return this.assessmentsService.getHistory(employeeId);
  }

  @Get('results/employee/:employeeId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get screening results for an employee' })
  async getResults(@Param('employeeId', ParseUuidPipe) employeeId: string) {
    return this.assessmentsService.getResults(employeeId);
  }

  @Get('results/case/:caseId')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get screening results for a case' })
  async getResultsByCaseId(@Param('caseId', ParseUuidPipe) caseId: string) {
    return this.assessmentsService.getResultsByCaseId(caseId);
  }

  // --- Account Config ---

  @Get('account/:accountId/config')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'read')
  @ApiOperation({ summary: 'Get screening config for an account' })
  async getAccountConfig(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.assessmentsService.getAccountConfig(accountId);
  }

  @Put('account/:accountId/config')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'EAPCounseling_Manager',
    'EAPCounseling_Counselor',
    'Regular_User',
    'Regular_User_Admin',
  )
  @RequirePermission('assessments', 'update')
  @ApiOperation({ summary: 'Set screening config for an account (replaces all)' })
  async setAccountConfig(
    @Param('accountId', ParseUuidPipe) accountId: string,
    @Body()
    body: {
      configs: {
        templateId: string;
        isEnabled: boolean;
        isMandatory: boolean;
        frequency: string;
      }[];
    },
    @CurrentUser('sub') actorId: string,
  ) {
    return this.assessmentsService.setAccountConfig(accountId, body.configs, actorId);
  }
}
