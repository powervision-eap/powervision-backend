import { Controller, Get, Patch, Post, Put, Delete, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProfileService } from './profile.service';
import {
  UpdateProfileDto,
  UpdateAvatarDto,
  MobileChangePasswordDto,
  UpdateNotificationPreferencesDto,
} from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';

@ApiTags('Profile')
@ApiBearerAuth()
@Controller('mobile/profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get employee profile' })
  async getProfile(@CurrentUser('sub') employeeId: string) {
    return this.profileService.getProfile(employeeId);
  }

  @Patch()
  @RequirePermission('mobile_client_portal', 'update')
  @ApiOperation({ summary: 'Update employee profile' })
  async updateProfile(@CurrentUser('sub') employeeId: string, @Body() dto: UpdateProfileDto) {
    return this.profileService.updateProfile(employeeId, dto);
  }

  @Patch('avatar')
  @RequirePermission('mobile_client_portal', 'update')
  @ApiOperation({ summary: 'Update employee avatar' })
  async updateAvatar(@CurrentUser('sub') employeeId: string, @Body() dto: UpdateAvatarDto) {
    return this.profileService.updateAvatar(employeeId, dto.avatarUrl || '');
  }

  @Get('eap-coverage')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get EAP coverage details' })
  async getEapCoverage(@CurrentUser('sub') employeeId: string) {
    return this.profileService.getEapCoverage(employeeId);
  }

  @Get('dependents')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get employee dependents' })
  async getDependents(@CurrentUser('sub') employeeId: string) {
    return this.profileService.getDependents(employeeId);
  }

  @Post('dependents/:dependentId/generate-code')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Generate a time-limited registration code for a dependent' })
  async generateDependentCode(
    @CurrentUser('sub') employeeId: string,
    @Param('dependentId', ParseUuidPipe) dependentId: string,
  ) {
    return this.profileService.generateDependentCode(employeeId, dependentId);
  }

  @Delete('avatar')
  @RequirePermission('mobile_client_portal', 'delete')
  @ApiOperation({ summary: 'Remove employee avatar' })
  async removeAvatar(@CurrentUser('sub') employeeId: string) {
    return this.profileService.removeAvatar(employeeId);
  }

  @Delete('dependents/:id')
  @RequirePermission('mobile_client_portal', 'delete')
  @ApiOperation({ summary: 'Soft delete a dependent' })
  async deleteDependent(
    @CurrentUser('sub') employeeId: string,
    @Param('id', ParseUuidPipe) dependentId: string,
  ) {
    return this.profileService.deleteDependent(employeeId, dependentId);
  }

  @Post('change-password')
  @RequirePermission('mobile_client_portal', 'update')
  @ApiOperation({ summary: 'Change employee password' })
  async changePassword(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: MobileChangePasswordDto,
  ) {
    return this.profileService.changePassword(employeeId, dto.currentPassword, dto.newPassword);
  }

  @Put('notification-preferences')
  @RequirePermission('mobile_client_portal', 'update')
  @ApiOperation({ summary: 'Update notification preferences' })
  async updateNotificationPreferences(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.profileService.updateNotificationPreferences(employeeId, dto);
  }

  @Get('usage-summary')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get usage summary (sessions used, remaining)' })
  async getUsageSummary(@CurrentUser('sub') employeeId: string) {
    return this.profileService.getUsageSummary(employeeId);
  }
}
