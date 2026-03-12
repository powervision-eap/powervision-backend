import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ChatService } from './chat.service';
import { AzureSignalRService } from '@/integrations/azure-signalr/azure-signalr.service';
import { AuditService } from '@/modules/audit/audit.service';
import { ChatMessage, Case } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createCase } from '../../../test/utils/fixtures';

describe('ChatService', () => {
  let service: ChatService;
  let chatMessageRepository: ReturnType<typeof createMockRepository>;
  let caseRepository: ReturnType<typeof createMockRepository>;
  let signalRService: {
    sendToGroup: jest.Mock;
    addUserToGroup: jest.Mock;
    removeUserFromGroup: jest.Mock;
  };
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    chatMessageRepository = createMockRepository();
    caseRepository = createMockRepository();
    signalRService = {
      sendToGroup: jest.fn(),
      addUserToGroup: jest.fn(),
      removeUserFromGroup: jest.fn(),
    };
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        {
          provide: getRepositoryToken(ChatMessage),
          useValue: chatMessageRepository,
        },
        {
          provide: getRepositoryToken(Case),
          useValue: caseRepository,
        },
        {
          provide: AzureSignalRService,
          useValue: signalRService,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<ChatService>(ChatService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('sendMessage', () => {
    const senderId = 'employee-uuid';
    const senderType = 'employee';
    const sendMessageDto = {
      caseId: 'case-uuid',
      content: 'Hello, I need help',
      contentType: 'text' as const,
    };

    const mockCase = createCase({
      id: 'case-uuid',
      employeeId: 'employee-uuid',
      providerId: 'provider-uuid',
    });

    it('should successfully send message from employee', async () => {
      caseRepository.findOne.mockResolvedValue(mockCase);
      const messageToCreate = {
        caseId: sendMessageDto.caseId,
        senderId,
        senderType,
        content: sendMessageDto.content,
        contentType: 'text',
        fileUrl: null,
        createdBy: senderId,
      };
      const savedMessage = {
        id: 'message-uuid',
        ...messageToCreate,
        createdAt: new Date(),
      };
      chatMessageRepository.create.mockReturnValue(messageToCreate);
      chatMessageRepository.save.mockResolvedValue(savedMessage);

      const result = await service.sendMessage(senderId, senderType, sendMessageDto);

      expect(caseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'case-uuid', deletedAt: expect.anything() },
      });
      expect(chatMessageRepository.create).toHaveBeenCalledWith({
        caseId: 'case-uuid',
        senderId,
        senderType,
        content: 'Hello, I need help',
        contentType: 'text',
        fileUrl: null,
        createdBy: senderId,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'chat_message',
          entityId: savedMessage.id,
          actorId: senderId,
        }),
      );
      expect(signalRService.sendToGroup).toHaveBeenCalledWith(`case:${sendMessageDto.caseId}`, {
        type: 'new_message',
        message: savedMessage,
      });
      expect(result).toEqual(savedMessage);
    });

    it('should successfully send message from provider', async () => {
      const providerSenderId = 'provider-uuid';
      const providerSenderType = 'provider';
      caseRepository.findOne.mockResolvedValue(mockCase);
      const messageToCreate = {
        caseId: sendMessageDto.caseId,
        senderId: providerSenderId,
        senderType: providerSenderType,
        content: sendMessageDto.content,
        contentType: 'text',
        fileUrl: null,
        createdBy: providerSenderId,
      };
      const savedMessage = {
        id: 'message-uuid',
        ...messageToCreate,
        createdAt: new Date(),
      };
      chatMessageRepository.create.mockReturnValue(messageToCreate);
      chatMessageRepository.save.mockResolvedValue(savedMessage);

      const result = await service.sendMessage(
        providerSenderId,
        providerSenderType,
        sendMessageDto,
      );

      expect(chatMessageRepository.save).toHaveBeenCalled();
      expect(signalRService.sendToGroup).toHaveBeenCalled();
      expect(result).toEqual(savedMessage);
    });

    it('should throw NotFoundException if case does not exist', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.sendMessage(senderId, senderType, sendMessageDto)).rejects.toThrow(
        new NotFoundException('Case not found'),
      );
    });

    it('should throw ForbiddenException if employee is not authorized', async () => {
      const unauthorizedCase = createCase({
        id: 'case-uuid',
        employeeId: 'different-employee-uuid',
        providerId: 'provider-uuid',
      });
      caseRepository.findOne.mockResolvedValue(unauthorizedCase);

      await expect(service.sendMessage(senderId, senderType, sendMessageDto)).rejects.toThrow(
        new ForbiddenException('Not authorized to send messages in this case'),
      );
    });

    it('should throw ForbiddenException if provider is not authorized', async () => {
      const providerSenderId = 'different-provider-uuid';
      const providerSenderType = 'provider';
      caseRepository.findOne.mockResolvedValue(mockCase);

      await expect(
        service.sendMessage(providerSenderId, providerSenderType, sendMessageDto),
      ).rejects.toThrow(new ForbiddenException('Not authorized to send messages in this case'));
    });

    it('should default contentType to text when not provided', async () => {
      const dtoNoContentType = {
        caseId: 'case-uuid',
        content: 'Message without contentType',
      };
      caseRepository.findOne.mockResolvedValue(mockCase);
      chatMessageRepository.create.mockReturnValue({
        ...dtoNoContentType,
        senderId,
        senderType,
        contentType: 'text',
        fileUrl: null,
        createdBy: senderId,
      });
      chatMessageRepository.save.mockResolvedValue({
        id: 'msg-uuid',
        ...dtoNoContentType,
        senderId,
        senderType,
        contentType: 'text',
        fileUrl: null,
        createdBy: senderId,
      });

      await service.sendMessage(senderId, senderType, dtoNoContentType);

      expect(chatMessageRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: 'text',
          fileUrl: null,
        }),
      );
    });
  });

  describe('getMessages', () => {
    const caseId = 'case-uuid';
    const userId = 'employee-uuid';
    const senderType = 'employee';
    const limit = 20;
    const offset = 0;

    const mockCase = createCase({
      id: caseId,
      employeeId: userId,
      providerId: 'provider-uuid',
    });

    const mockMessages = [
      {
        id: 'message-1',
        content: 'Hello',
        senderId: userId,
        senderType,
        createdAt: new Date(),
      },
      {
        id: 'message-2',
        content: 'Hi there',
        senderId: 'provider-uuid',
        senderType: 'provider',
        createdAt: new Date(),
      },
    ];

    it('should successfully return paginated messages', async () => {
      caseRepository.findOne.mockResolvedValue(mockCase);
      chatMessageRepository.findAndCount.mockResolvedValue([mockMessages, 2]);

      const result = await service.getMessages(caseId, userId, senderType, limit, offset);

      expect(caseRepository.findOne).toHaveBeenCalledWith({
        where: { id: caseId, deletedAt: expect.anything() },
      });
      expect(chatMessageRepository.findAndCount).toHaveBeenCalledWith({
        where: { caseId, deletedAt: expect.anything() },
        order: { createdAt: 'DESC' },
        take: limit,
        skip: offset,
      });
      expect(result).toEqual({
        messages: mockMessages,
        total: 2,
        limit,
        offset,
      });
    });

    it('should throw NotFoundException if case does not exist', async () => {
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.getMessages(caseId, userId, senderType, limit, offset)).rejects.toThrow(
        new NotFoundException('Case not found'),
      );
    });

    it('should throw ForbiddenException if employee is not authorized', async () => {
      const unauthorizedCase = createCase({
        id: caseId,
        employeeId: 'different-employee-uuid',
        providerId: 'provider-uuid',
      });
      caseRepository.findOne.mockResolvedValue(unauthorizedCase);

      await expect(service.getMessages(caseId, userId, senderType, limit, offset)).rejects.toThrow(
        new ForbiddenException('Not authorized'),
      );
    });

    it('should throw ForbiddenException if provider is not authorized', async () => {
      caseRepository.findOne.mockResolvedValue(mockCase);

      await expect(
        service.getMessages(caseId, 'different-provider-uuid', 'provider', limit, offset),
      ).rejects.toThrow(new ForbiddenException('Not authorized'));
    });

    it('should use default limit and offset when not provided', async () => {
      caseRepository.findOne.mockResolvedValue(mockCase);
      chatMessageRepository.findAndCount.mockResolvedValue([mockMessages, 2]);

      const result = await service.getMessages(caseId, userId, senderType);

      expect(chatMessageRepository.findAndCount).toHaveBeenCalledWith({
        where: { caseId, deletedAt: expect.anything() },
        order: { createdAt: 'DESC' },
        take: 50,
        skip: 0,
      });
      expect(result.limit).toBe(50);
      expect(result.offset).toBe(0);
    });
  });

  describe('markAsRead', () => {
    const caseId = 'case-uuid';
    const userId = 'employee-uuid';
    const senderType = 'employee';

    it('should successfully mark messages as read from employee side', async () => {
      const queryBuilder = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 5 }),
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.markAsRead(caseId, userId, senderType);

      expect(chatMessageRepository.createQueryBuilder).toHaveBeenCalled();
      expect(queryBuilder.update).toHaveBeenCalled();
      expect(queryBuilder.set).toHaveBeenCalledWith({ isRead: true, readAt: expect.any(Date) });
      expect(queryBuilder.where).toHaveBeenCalledWith('case_id = :caseId', { caseId });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('sender_type = :otherSenderType', {
        otherSenderType: 'provider',
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'chat_message',
          entityId: caseId,
          actorId: userId,
        }),
      );
      expect(signalRService.sendToGroup).toHaveBeenCalledWith(`case:${caseId}`, {
        type: 'messages_read',
        readBy: userId,
        senderType,
      });
      expect(result).toEqual({ marked: true });
    });

    it('should mark messages from employee as read when provider reads them', async () => {
      const providerSenderType = 'provider';
      const queryBuilder = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 3 }),
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.markAsRead(caseId, userId, providerSenderType);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('sender_type = :otherSenderType', {
        otherSenderType: 'employee',
      });
      expect(result).toEqual({ marked: true });
    });

    it('should throw BadRequestException for invalid sender type', async () => {
      await expect(service.markAsRead(caseId, userId, 'invalid_type')).rejects.toThrow(
        'Invalid sender type',
      );
    });
  });

  describe('getUnreadCount', () => {
    const userId = 'employee-uuid';
    const senderType = 'employee';

    it('should return unread count for employee', async () => {
      const queryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(3),
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getUnreadCount(userId, senderType);

      expect(chatMessageRepository.createQueryBuilder).toHaveBeenCalledWith('msg');
      expect(queryBuilder.innerJoin).toHaveBeenCalledWith('cases', 'c', 'msg.case_id = c.id');
      expect(queryBuilder.where).toHaveBeenCalledWith('c.employee_id = :userId', { userId });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('msg.sender_type = :otherSenderType', {
        otherSenderType: 'provider',
      });
      expect(result).toEqual({ unreadCount: 3 });
    });

    it('should return unread count for provider', async () => {
      const providerSenderType = 'provider';
      const queryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(5),
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getUnreadCount(userId, providerSenderType);

      expect(queryBuilder.where).toHaveBeenCalledWith('c.provider_id = :userId', { userId });
      expect(result).toEqual({ unreadCount: 5 });
    });

    it('should throw BadRequestException for invalid sender type', async () => {
      await expect(service.getUnreadCount(userId, 'invalid_type')).rejects.toThrow(
        'Invalid sender type',
      );
    });
  });

  describe('getConversations', () => {
    it('should return conversations sorted by unread then date', async () => {
      const cases = [
        createCase({ id: 'case-1', employeeId: 'emp-1', caseNumber: 'CASE-001', status: 'open' }),
        createCase({ id: 'case-2', employeeId: 'emp-1', caseNumber: 'CASE-002', status: 'open' }),
      ];

      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(cases),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      // case-1: has unread message
      chatMessageRepository.findOne
        .mockResolvedValueOnce({
          id: 'msg-1',
          content: 'Hello',
          contentType: 'text',
          senderType: 'provider',
          createdAt: new Date('2026-02-14T10:00:00Z'),
          isRead: false,
        })
        // case-2: no messages
        .mockResolvedValueOnce(null);

      const msgQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest
          .fn()
          .mockResolvedValueOnce(2) // case-1 unread
          .mockResolvedValueOnce(0), // case-2 unread
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(msgQb as any);

      const result = await service.getConversations('emp-1', 'employee');

      expect(result.conversations).toHaveLength(2);
      // Unread conversations come first
      expect(result.conversations[0].caseId).toBe('case-1');
      expect(result.conversations[0].unreadCount).toBe(2);
      expect(result.conversations[1].lastMessage).toBeNull();
    });

    it('should return empty conversations when no cases', async () => {
      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      const result = await service.getConversations('emp-1', 'employee');

      expect(result.conversations).toHaveLength(0);
    });

    it('should throw BadRequestException for invalid sender type', async () => {
      await expect(service.getConversations('emp-1', 'invalid')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should place conversations with unread before those without', async () => {
      // 3 cases to force multiple sort comparisons and hit return -1 and return 1
      const cases = [
        createCase({ id: 'case-a', employeeId: 'emp-1', caseNumber: 'CASE-A', status: 'open' }),
        createCase({ id: 'case-b', employeeId: 'emp-1', caseNumber: 'CASE-B', status: 'open' }),
        createCase({ id: 'case-c', employeeId: 'emp-1', caseNumber: 'CASE-C', status: 'open' }),
      ];

      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(cases),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      // case-a: no message, case-b: has message, case-c: has message
      chatMessageRepository.findOne
        .mockResolvedValueOnce(null) // case-a: no lastMessage
        .mockResolvedValueOnce({
          id: 'msg-b',
          content: 'Message B',
          contentType: 'text',
          senderType: 'provider',
          createdAt: new Date('2026-02-12T10:00:00Z'),
          isRead: false,
        })
        .mockResolvedValueOnce({
          id: 'msg-c',
          content: 'Message C',
          contentType: 'text',
          senderType: 'provider',
          createdAt: new Date('2026-02-14T10:00:00Z'),
          isRead: true,
        });

      // case-a: 0 unread, case-b: 5 unread, case-c: 0 unread
      const msgQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest
          .fn()
          .mockResolvedValueOnce(0) // case-a unread
          .mockResolvedValueOnce(5) // case-b unread
          .mockResolvedValueOnce(0), // case-c unread
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(msgQb as any);

      const result = await service.getConversations('emp-1', 'employee');

      expect(result.conversations).toHaveLength(3);
      // case-b should come first (has unread)
      expect(result.conversations[0].caseId).toBe('case-b');
      expect(result.conversations[0].unreadCount).toBe(5);
      // case-c and case-a should follow sorted by date
      // case-c has a message from 2026-02-14, case-a has no message (Date(0))
      expect(result.conversations[1].caseId).toBe('case-c');
      expect(result.conversations[2].caseId).toBe('case-a');
    });

    it('should sort by date when both conversations have unread messages', async () => {
      const cases = [
        createCase({ id: 'case-1', employeeId: 'emp-1', caseNumber: 'CASE-001', status: 'open' }),
        createCase({ id: 'case-2', employeeId: 'emp-1', caseNumber: 'CASE-002', status: 'open' }),
      ];

      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(cases),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      // Both conversations have messages
      chatMessageRepository.findOne
        .mockResolvedValueOnce({
          id: 'msg-1',
          content: 'Older message',
          contentType: 'text',
          senderType: 'provider',
          createdAt: new Date('2026-02-10T10:00:00Z'),
          isRead: false,
        })
        .mockResolvedValueOnce({
          id: 'msg-2',
          content: 'Newer message',
          contentType: 'text',
          senderType: 'provider',
          createdAt: new Date('2026-02-14T10:00:00Z'),
          isRead: false,
        });

      const msgQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest
          .fn()
          .mockResolvedValueOnce(3) // case-1 unread
          .mockResolvedValueOnce(1), // case-2 unread
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(msgQb as any);

      const result = await service.getConversations('emp-1', 'employee');

      expect(result.conversations).toHaveLength(2);
      // Both have unread, so sort falls through to date comparison
      // case-2 has newer message, should come first
      expect(result.conversations[0].caseId).toBe('case-2');
      expect(result.conversations[1].caseId).toBe('case-1');
    });

    it('should sort conversations with null lastMessage using new Date(0) fallback', async () => {
      const cases = [
        createCase({ id: 'case-1', employeeId: 'emp-1', caseNumber: 'CASE-001', status: 'open' }),
        createCase({ id: 'case-2', employeeId: 'emp-1', caseNumber: 'CASE-002', status: 'open' }),
      ];

      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(cases),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      // Both conversations have no messages (lastMessage = null)
      chatMessageRepository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      const msgQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(0),
      };
      chatMessageRepository.createQueryBuilder.mockReturnValue(msgQb as any);

      const result = await service.getConversations('emp-1', 'employee');

      expect(result.conversations).toHaveLength(2);
      // Both have null lastMessage, so the || new Date(0) fallback is exercised
      expect(result.conversations[0].lastMessage).toBeNull();
      expect(result.conversations[1].lastMessage).toBeNull();
    });

    it('should use provider_id field for provider sender type', async () => {
      const caseQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      caseRepository.createQueryBuilder.mockReturnValue(caseQb as any);

      await service.getConversations('prov-1', 'provider');

      expect(caseQb.where).toHaveBeenCalledWith('c.provider_id = :userId', { userId: 'prov-1' });
    });
  });

  describe('joinCaseGroup', () => {
    const userId = 'employee-uuid';
    const caseId = 'case-uuid';

    it('should successfully add user to SignalR group', async () => {
      const result = await service.joinCaseGroup(userId, caseId);

      expect(signalRService.addUserToGroup).toHaveBeenCalledWith(userId, `case:${caseId}`);
      expect(result).toEqual({ joined: true });
    });
  });

  describe('leaveCaseGroup', () => {
    const userId = 'employee-uuid';
    const caseId = 'case-uuid';

    it('should successfully remove user from SignalR group', async () => {
      const result = await service.leaveCaseGroup(userId, caseId);

      expect(signalRService.removeUserFromGroup).toHaveBeenCalledWith(userId, `case:${caseId}`);
      expect(result).toEqual({ left: true });
    });
  });
});
