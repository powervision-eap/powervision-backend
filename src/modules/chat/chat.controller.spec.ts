import { Test, TestingModule } from '@nestjs/testing';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { AzureSignalRService } from '@/integrations/azure-signalr/azure-signalr.service';
import { SendMessageDto } from './dto';
import { JwtPayload } from '@/common/decorators/current-user.decorator';

describe('ChatController', () => {
  let controller: ChatController;
  let service: jest.Mocked<ChatService>;

  const mockEmployeeUser: JwtPayload = {
    sub: 'employee-uuid',
    email: 'employee@example.com',
    role: 'employee',
  };

  const mockCounselorUser: JwtPayload = {
    sub: 'counselor-uuid',
    email: 'counselor@example.com',
    role: 'EAPCounseling_Counselor',
  };

  const mockMessage = {
    id: 'message-uuid',
    caseId: 'case-uuid',
    senderId: 'employee-uuid',
    senderType: 'employee',
    content: 'Hello, I need help',
    readByEmployee: true,
    readByProvider: false,
    createdAt: new Date(),
  } as any;

  beforeEach(async () => {
    const mockService = {
      sendMessage: jest.fn(),
      getMessages: jest.fn(),
      markAsRead: jest.fn(),
      getUnreadCount: jest.fn(),
      getConversations: jest.fn(),
      joinCaseGroup: jest.fn(),
      leaveCaseGroup: jest.fn(),
    };

    const mockSignalRService = {
      sendToGroup: jest.fn().mockResolvedValue(undefined),
      addUserToGroup: jest.fn().mockResolvedValue(undefined),
      removeUserFromGroup: jest.fn().mockResolvedValue(undefined),
      generateClientAccessUri: jest.fn().mockResolvedValue(null),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ChatController],
      providers: [
        { provide: ChatService, useValue: mockService },
        { provide: AzureSignalRService, useValue: mockSignalRService },
      ],
    }).compile();

    controller = module.get<ChatController>(ChatController);
    service = module.get(ChatService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getSenderType', () => {
    it('should return "provider" for EAPCounseling_Counselor role', async () => {
      const counselorUser: JwtPayload = {
        sub: 'counselor-1',
        email: 'counselor@example.com',
        role: 'EAPCounseling_Counselor',
      };
      service.getConversations.mockResolvedValue({ conversations: [] });

      await controller.getConversations(counselorUser);

      expect(service.getConversations).toHaveBeenCalledWith('counselor-1', 'provider');
    });

    it('should return "employee" for Regular_User role', async () => {
      const regularUser: JwtPayload = {
        sub: 'user-1',
        email: 'user@example.com',
        role: 'Regular_User',
      };
      service.getConversations.mockResolvedValue({ conversations: [] });

      await controller.getConversations(regularUser);

      expect(service.getConversations).toHaveBeenCalledWith('user-1', 'employee');
    });

    it('should return "employee" for Super_Admin role (default)', async () => {
      const adminUser: JwtPayload = {
        sub: 'admin-1',
        email: 'admin@example.com',
        role: 'Super_Admin',
      };
      service.getConversations.mockResolvedValue({ conversations: [] });

      await controller.getConversations(adminUser);

      expect(service.getConversations).toHaveBeenCalledWith('admin-1', 'employee');
    });

    it('should return "employee" for any unrecognized role', async () => {
      const unknownUser: JwtPayload = {
        sub: 'user-2',
        email: 'unknown@example.com',
        role: 'UnknownRole',
      };
      service.getConversations.mockResolvedValue({ conversations: [] });

      await controller.getConversations(unknownUser);

      expect(service.getConversations).toHaveBeenCalledWith('user-2', 'employee');
    });
  });

  describe('negotiateSignalR', () => {
    it('should return hub URL and access token when SignalR is configured', async () => {
      // Covers line 36-37: result is non-null → returned directly
      const hubResult = { url: 'https://signalr.azure.com/hub', accessToken: 'tok123' };
      const signalRService = controller['signalRService'] as jest.Mocked<AzureSignalRService>;
      (signalRService.generateClientAccessUri as jest.Mock).mockResolvedValueOnce(hubResult);

      const result = await controller.negotiateSignalR(mockEmployeeUser);

      expect(result).toEqual(hubResult);
      expect(signalRService.generateClientAccessUri).toHaveBeenCalledWith('chat', 'employee-uuid');
    });

    it('should return fallback object when SignalR is not configured (null result)', async () => {
      // Covers line 37: result ?? { url: null, accessToken: null, message: ... }
      const signalRService = controller['signalRService'] as jest.Mocked<AzureSignalRService>;
      (signalRService.generateClientAccessUri as jest.Mock).mockResolvedValueOnce(null);

      const result = await controller.negotiateSignalR(mockEmployeeUser);

      expect(result).toEqual({ url: null, accessToken: null, message: 'SignalR not configured' });
    });
  });

  describe('getConversations', () => {
    it('should return conversations for employee', async () => {
      const conversations = {
        conversations: [
          {
            caseId: 'case-1',
            caseNumber: 'CASE-001',
            status: 'open',
            lastMessage: null,
            unreadCount: 0,
          },
        ],
      };
      service.getConversations.mockResolvedValue(conversations);

      const result = await controller.getConversations(mockEmployeeUser);

      expect(result).toEqual(conversations);
      expect(service.getConversations).toHaveBeenCalledWith('employee-uuid', 'employee');
    });

    it('should use provider sender type for counselor', async () => {
      service.getConversations.mockResolvedValue({ conversations: [] });

      await controller.getConversations(mockCounselorUser);

      expect(service.getConversations).toHaveBeenCalledWith('counselor-uuid', 'provider');
    });
  });

  describe('sendMessage', () => {
    it('should send a message from employee', async () => {
      const dto: SendMessageDto = {
        caseId: 'case-uuid',
        content: 'Hello, I need help',
      };

      service.sendMessage.mockResolvedValue(mockMessage);

      const result = await controller.sendMessage(mockEmployeeUser, dto);

      expect(result).toEqual(mockMessage);
      expect(service.sendMessage).toHaveBeenCalledWith('employee-uuid', 'employee', dto);
    });

    it('should send a message from counselor (provider)', async () => {
      const dto: SendMessageDto = {
        caseId: 'case-uuid',
        content: 'How can I assist you?',
      };

      const counselorMessage = {
        ...mockMessage,
        senderId: 'counselor-uuid',
        senderType: 'provider',
      };
      service.sendMessage.mockResolvedValue(counselorMessage);

      const result = await controller.sendMessage(mockCounselorUser, dto);

      expect(result).toEqual(counselorMessage);
      expect(service.sendMessage).toHaveBeenCalledWith('counselor-uuid', 'provider', dto);
    });
  });

  describe('getMessages', () => {
    it('should get messages for a case with default limit and offset', async () => {
      const messagesResponse = { messages: [mockMessage], total: 1, limit: 50, offset: 0 } as any;
      service.getMessages.mockResolvedValue(messagesResponse);

      const result = await controller.getMessages(
        'case-uuid',
        mockEmployeeUser,
        undefined,
        undefined,
      );

      expect(result).toEqual(messagesResponse);
      expect(service.getMessages).toHaveBeenCalledWith(
        'case-uuid',
        'employee-uuid',
        'employee',
        50,
        0,
      );
    });

    it('should get messages with custom limit and offset', async () => {
      const messagesResponse = { messages: [mockMessage], total: 1, limit: 100, offset: 10 } as any;
      service.getMessages.mockResolvedValue(messagesResponse);

      const result = await controller.getMessages('case-uuid', mockEmployeeUser, '100', '10');

      expect(result).toEqual(messagesResponse);
      expect(service.getMessages).toHaveBeenCalledWith(
        'case-uuid',
        'employee-uuid',
        'employee',
        100,
        10,
      );
    });

    it('should determine sender type correctly for counselor', async () => {
      const messagesResponse = { messages: [mockMessage], total: 1, limit: 50, offset: 0 } as any;
      service.getMessages.mockResolvedValue(messagesResponse);

      await controller.getMessages('case-uuid', mockCounselorUser, undefined, undefined);

      expect(service.getMessages).toHaveBeenCalledWith(
        'case-uuid',
        'counselor-uuid',
        'provider',
        50,
        0,
      );
    });
  });

  describe('markAsRead', () => {
    it('should mark messages as read for employee', async () => {
      service.markAsRead.mockResolvedValue({ marked: true });

      const result = await controller.markAsRead('case-uuid', mockEmployeeUser);

      expect(result).toEqual({ marked: true });
      expect(service.markAsRead).toHaveBeenCalledWith('case-uuid', 'employee-uuid', 'employee');
    });

    it('should mark messages as read for counselor', async () => {
      service.markAsRead.mockResolvedValue({ marked: true });

      const result = await controller.markAsRead('case-uuid', mockCounselorUser);

      expect(result).toEqual({ marked: true });
      expect(service.markAsRead).toHaveBeenCalledWith('case-uuid', 'counselor-uuid', 'provider');
    });
  });

  describe('getUnreadCount', () => {
    it('should get unread count for employee', async () => {
      service.getUnreadCount.mockResolvedValue({ unreadCount: 5 });

      const result = await controller.getUnreadCount(mockEmployeeUser);

      expect(result).toEqual({ unreadCount: 5 });
      expect(service.getUnreadCount).toHaveBeenCalledWith('employee-uuid', 'employee');
    });

    it('should get unread count for counselor', async () => {
      service.getUnreadCount.mockResolvedValue({ unreadCount: 10 });

      const result = await controller.getUnreadCount(mockCounselorUser);

      expect(result).toEqual({ unreadCount: 10 });
      expect(service.getUnreadCount).toHaveBeenCalledWith('counselor-uuid', 'provider');
    });
  });

  describe('joinCaseGroup', () => {
    it('should join a case chat group', async () => {
      service.joinCaseGroup.mockResolvedValue({ joined: true });

      const result = await controller.joinCaseGroup('user-uuid', 'case-uuid');

      expect(result).toEqual({ joined: true });
      expect(service.joinCaseGroup).toHaveBeenCalledWith('user-uuid', 'case-uuid');
    });
  });

  describe('leaveCaseGroup', () => {
    it('should leave a case chat group', async () => {
      service.leaveCaseGroup.mockResolvedValue({ left: true });

      const result = await controller.leaveCaseGroup('user-uuid', 'case-uuid');

      expect(result).toEqual({ left: true });
      expect(service.leaveCaseGroup).toHaveBeenCalledWith('user-uuid', 'case-uuid');
    });
  });
});
