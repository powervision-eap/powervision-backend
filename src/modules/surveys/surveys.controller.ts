import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SurveysService } from './surveys.service';
import { SubmitSurveyDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles, RequirePermission } from '@/common/decorators';

@ApiTags('Surveys')
@ApiBearerAuth()
@Controller('surveys')
export class SurveysController {
  constructor(private readonly surveysService: SurveysService) {}

  @Post()
  @Roles('Regular_User', 'Regular_User_Admin')
  @ApiOperation({ summary: 'Submit a post-session satisfaction survey' })
  async submit(@CurrentUser('sub') employeeId: string, @Body() dto: SubmitSurveyDto) {
    return this.surveysService.submit(employeeId, dto);
  }

  @Get('pending')
  @Roles('Regular_User', 'Regular_User_Admin')
  @ApiOperation({ summary: 'Get completed sessions without a survey' })
  async getPending(@CurrentUser('sub') employeeId: string) {
    return this.surveysService.getPendingSurveys(employeeId);
  }

  @Get('results')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'EAPCounseling_Manager',
    'AccountManagement_Manager',
  )
  @RequirePermission('feedbacks', 'read')
  @ApiOperation({ summary: 'Get survey results (admin view)' })
  async getResults(
    @Query('accountId') accountId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.surveysService.getResults({ accountId, providerId });
  }
}
