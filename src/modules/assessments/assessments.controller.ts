import { Controller, Get, Post, Put, Delete, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AssessmentsService } from './assessments.service';
import { SubmitAssessmentDto, StartAssessmentDto, SaveProgressDto } from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';

@ApiTags('Assessments')
@ApiBearerAuth()
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  // --- Templates ---

  @Get('templates')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get all active assessment templates' })
  async getTemplates() {
    return this.assessmentsService.getTemplates();
  }

  @Get('templates/:id')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get assessment template by ID' })
  async getTemplateById(@Param('id', ParseUuidPipe) id: string) {
    return this.assessmentsService.getTemplateById(id);
  }

  // --- Draft Workflow ---

  @Post('responses')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: 'Start a new assessment (creates draft)' })
  async startAssessment(@Body() dto: StartAssessmentDto, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.startAssessment(dto, actorId);
  }

  @Put('responses/:id/progress')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: 'Save draft progress (partial answers)' })
  async saveProgress(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: SaveProgressDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.assessmentsService.saveProgress(id, dto, actorId);
  }

  @Get('in-progress/:type')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: 'Check for incomplete assessment of given type' })
  async getInProgress(@Param('type') type: string, @CurrentUser('sub') employeeId: string) {
    return this.assessmentsService.getInProgress(employeeId, type);
  }

  @Delete('responses/:id')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: 'Cancel a draft assessment (soft delete)' })
  async cancelDraft(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.cancelDraft(id, actorId);
  }

  // --- Submit & Score ---

  @Post('submit')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Submit and score an assessment' })
  async submit(@Body() dto: SubmitAssessmentDto, @CurrentUser('sub') actorId: string) {
    return this.assessmentsService.submit(dto, actorId);
  }

  // --- Results ---

  @Get('results/:id')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: 'Get a specific assessment result by ID' })
  async getResultById(@Param('id', ParseUuidPipe) id: string) {
    return this.assessmentsService.getResultById(id);
  }

  @Get('history')
  @Roles('admin', 'manager', 'counselor', 'employee')
  @ApiOperation({ summary: "Get current user's completed assessment history" })
  async getHistory(@CurrentUser('sub') employeeId: string) {
    return this.assessmentsService.getHistory(employeeId);
  }

  @Get('results/employee/:employeeId')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get assessment results for an employee' })
  async getResults(@Param('employeeId', ParseUuidPipe) employeeId: string) {
    return this.assessmentsService.getResults(employeeId);
  }

  @Get('results/case/:caseId')
  @Roles('admin', 'manager', 'counselor')
  @ApiOperation({ summary: 'Get assessment results for a case' })
  async getResultsByCaseId(@Param('caseId', ParseUuidPipe) caseId: string) {
    return this.assessmentsService.getResultsByCaseId(caseId);
  }

  // --- Account Config ---

  @Get('account/:accountId/config')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get assessment config for an account' })
  async getAccountConfig(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.assessmentsService.getAccountConfig(accountId);
  }

  @Put('account/:accountId/config')
  @Roles('admin')
  @ApiOperation({ summary: 'Set assessment config for an account (replaces all)' })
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
