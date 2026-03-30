import { Controller, Post, Delete, Get, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { RegisterTokenDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('mobile/notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('register-token')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Register a push notification token' })
  async registerToken(@CurrentUser('sub') employeeId: string, @Body() dto: RegisterTokenDto) {
    return this.notificationsService.registerToken(employeeId, dto);
  }

  @Delete('unregister-token/:token')
  @RequirePermission('mobile_client_portal', 'delete')
  @ApiOperation({ summary: 'Unregister a push notification token' })
  async unregisterToken(@CurrentUser('sub') employeeId: string, @Param('token') token: string) {
    return this.notificationsService.unregisterToken(employeeId, token);
  }

  @Get('tokens')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get active push tokens' })
  async getTokens(@CurrentUser('sub') employeeId: string) {
    return this.notificationsService.getActiveTokens(employeeId);
  }
}
