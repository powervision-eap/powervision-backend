import { Controller, Post, Delete, Get, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { RegisterTokenDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('mobile/notifications')
@Roles('Regular_User', 'Regular_User_Admin')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('register-token')
  @ApiOperation({ summary: 'Register a push notification token' })
  async registerToken(@CurrentUser('sub') employeeId: string, @Body() dto: RegisterTokenDto) {
    return this.notificationsService.registerToken(employeeId, dto);
  }

  @Delete('unregister-token/:token')
  @ApiOperation({ summary: 'Unregister a push notification token' })
  async unregisterToken(@CurrentUser('sub') employeeId: string, @Param('token') token: string) {
    return this.notificationsService.unregisterToken(employeeId, token);
  }

  @Get('tokens')
  @ApiOperation({ summary: 'Get active push tokens' })
  async getTokens(@CurrentUser('sub') employeeId: string) {
    return this.notificationsService.getActiveTokens(employeeId);
  }
}
