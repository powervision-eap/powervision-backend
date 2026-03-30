import { Controller, Get, Post, Param, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { AzureSignalRService } from '@/integrations/azure-signalr/azure-signalr.service';
import { SendMessageDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtPayload } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';

/**
 * Determine sender type from JWT role.
 * Mobile employees have role 'employee', counselors have role 'counselor'.
 */
function getSenderType(user: JwtPayload): string {
  return user.role === 'EAPCounseling_Counselor' ? 'provider' : 'employee';
}

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('mobile/chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly signalRService: AzureSignalRService,
  ) {}

  /**
   * ✅ Azure MCP Best Practice: SignalR Serverless negotiate endpoint
   * Client calls this to get the hub URL + access token for Azure SignalR
   * The client then connects: HubConnectionBuilder().withUrl(url, { accessTokenFactory: () => accessToken })
   * GET /api/mobile/chat/signalr/negotiate
   */
  @Get('signalr/negotiate')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get Azure SignalR client access token (Serverless negotiate)' })
  async negotiateSignalR(@CurrentUser() user: JwtPayload) {
    const result = await this.signalRService.generateClientAccessUri('chat', user.sub);
    return result ?? { url: null, accessToken: null, message: 'SignalR not configured' };
  }

  @Get('conversations')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'List user conversations (cases with messages)' })
  async getConversations(@CurrentUser() user: JwtPayload) {
    return this.chatService.getConversations(user.sub, getSenderType(user));
  }

  @Post('send')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Send a chat message' })
  async sendMessage(@CurrentUser() user: JwtPayload, @Body() dto: SendMessageDto) {
    return this.chatService.sendMessage(user.sub, getSenderType(user), dto);
  }

  @Get('messages/:caseId')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get chat messages for a case' })
  async getMessages(
    @Param('caseId', ParseUuidPipe) caseId: string,
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.chatService.getMessages(
      caseId,
      user.sub,
      getSenderType(user),
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0,
    );
  }

  @Post('messages/:caseId/read')
  @RequirePermission('mobile_client_portal', 'update')
  @ApiOperation({ summary: 'Mark all messages in a case as read' })
  async markAsRead(
    @Param('caseId', ParseUuidPipe) caseId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.chatService.markAsRead(caseId, user.sub, getSenderType(user));
  }

  @Get('unread-count')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get total unread message count' })
  async getUnreadCount(@CurrentUser() user: JwtPayload) {
    return this.chatService.getUnreadCount(user.sub, getSenderType(user));
  }

  @Post('join/:caseId')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Join a case chat group (SignalR)' })
  async joinCaseGroup(
    @CurrentUser('sub') userId: string,
    @Param('caseId', ParseUuidPipe) caseId: string,
  ) {
    return this.chatService.joinCaseGroup(userId, caseId);
  }

  @Post('leave/:caseId')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Leave a case chat group (SignalR)' })
  async leaveCaseGroup(
    @CurrentUser('sub') userId: string,
    @Param('caseId', ParseUuidPipe) caseId: string,
  ) {
    return this.chatService.leaveCaseGroup(userId, caseId);
  }
}
