import { Controller, Get, Patch, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { SettingsService } from './settings.service';
import { UpdateSessionTimeoutDto } from './dto/session-timeout.dto';
import { CurrentUser } from '@/common/decorators';

@ApiTags('Settings')
@Controller('settings')
@ApiBearerAuth()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /**
   * GET /v1/settings/session-timeout
   * Readable by any authenticated user (used by auth store to get timeout at login).
   * No permission decorator intentionally — PermissionGuard passes when no permission
   * metadata is set, allowing any authenticated user to read this public setting.
   */
  @Get('session-timeout')
  @ApiOperation({ summary: 'Get current session timeout configuration' })
  getSessionTimeout() {
    return this.settingsService.getSessionTimeoutConfig();
  }

  /**
   * PATCH /v1/settings/session-timeout
   * Restricted to roles with settings_management:update permission (e.g. Super_Admin).
   */
  @Patch('session-timeout')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update session timeout configuration (Super Admin only)' })
  updateSessionTimeout(@Body() dto: UpdateSessionTimeoutDto, @CurrentUser('sub') actorId: string) {
    return this.settingsService.updateSessionTimeoutConfig(dto, actorId);
  }
}
