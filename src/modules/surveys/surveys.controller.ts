import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SurveysService } from './surveys.service';
import { SubmitSurveyDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';

@ApiTags('Surveys')
@ApiBearerAuth()
@Controller('surveys')
export class SurveysController {
  constructor(private readonly surveysService: SurveysService) {}

  @Post()
  @RequirePermission('mobile_feedback', 'create')
  @ApiOperation({ summary: 'Submit a post-session satisfaction survey' })
  async submit(@CurrentUser('sub') employeeId: string, @Body() dto: SubmitSurveyDto) {
    return this.surveysService.submit(employeeId, dto);
  }

  /**
   * Any authenticated user — pending surveys are shown on the reports/surveys
   * page, accessible to roles with regular_reports:read (not all of which
   * have mobile_feedback).
   */
  @Get('pending')
  @ApiOperation({ summary: 'Get completed sessions without a survey' })
  async getPending(@CurrentUser('sub') employeeId: string) {
    return this.surveysService.getPendingSurveys(employeeId);
  }

  /**
   * Any authenticated user — survey results are shown on the reports page,
   * accessible to roles with regular_reports:read (not all of which have
   * feedbacks).
   */
  @Get('results')
  @ApiOperation({ summary: 'Get survey results (admin view)' })
  async getResults(
    @Query('accountId') accountId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.surveysService.getResults({ accountId, providerId });
  }
}
