import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { ChatMessage, Case } from '@/database/entities';
import { AzureSignalRService } from '@/integrations/azure-signalr/azure-signalr.service';
import { AuditService } from '@/modules/audit/audit.service';
import { SendMessageDto } from './dto';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatMessage)
    private readonly messageRepository: Repository<ChatMessage>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    private readonly signalRService: AzureSignalRService,
    private readonly auditService: AuditService,
  ) {}

  async sendMessage(senderId: string, senderType: string, dto: SendMessageDto) {
    // Verify case exists and sender has access
    const caseEntity = await this.caseRepository.findOne({
      where: { id: dto.caseId, deletedAt: IsNull() },
    });
    if (!caseEntity) {
      throw new NotFoundException('Case not found');
    }

    // Verify sender is either the employee or the provider on this case
    if (senderType === 'employee' && caseEntity.employeeId !== senderId) {
      throw new ForbiddenException('Not authorized to send messages in this case');
    }
    if (senderType === 'provider' && caseEntity.providerId !== senderId) {
      throw new ForbiddenException('Not authorized to send messages in this case');
    }

    const message = this.messageRepository.create({
      caseId: dto.caseId,
      senderId,
      senderType,
      content: dto.content,
      contentType: dto.contentType || 'text',
      fileUrl: dto.fileUrl || null,
      createdBy: senderId,
    });

    const saved = await this.messageRepository.save(message);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'chat_message',
      entityId: saved.id,
      actorId: senderId,
      newValue: { caseId: dto.caseId, contentType: saved.contentType, senderType },
    });

    // Push message via SignalR to the case group
    await this.signalRService.sendToGroup(`case:${dto.caseId}`, {
      type: 'new_message',
      message: saved,
    });

    return saved;
  }

  async getMessages(caseId: string, userId: string, senderType: string, limit = 50, offset = 0) {
    // Verify access
    const caseEntity = await this.caseRepository.findOne({
      where: { id: caseId, deletedAt: IsNull() },
    });
    if (!caseEntity) {
      throw new NotFoundException('Case not found');
    }

    if (senderType === 'employee' && caseEntity.employeeId !== userId) {
      throw new ForbiddenException('Not authorized');
    }
    if (senderType === 'provider' && caseEntity.providerId !== userId) {
      throw new ForbiddenException('Not authorized');
    }

    const [messages, total] = await this.messageRepository.findAndCount({
      where: { caseId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });

    return { messages, total, limit, offset };
  }

  async markAsRead(caseId: string, userId: string, senderType: string) {
    if (!['employee', 'provider', 'system'].includes(senderType)) {
      throw new BadRequestException('Invalid sender type');
    }

    const otherSenderType = senderType === 'employee' ? 'provider' : 'employee';

    await this.messageRepository
      .createQueryBuilder()
      .update(ChatMessage)
      .set({ isRead: true, readAt: new Date() })
      .where('case_id = :caseId', { caseId })
      .andWhere('sender_type = :otherSenderType', { otherSenderType })
      .andWhere('is_read = false')
      .andWhere('deleted_at IS NULL')
      .execute();

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'chat_message',
      entityId: caseId,
      actorId: userId,
      newValue: { isRead: true, markedBySenderType: senderType },
    });

    await this.signalRService.sendToGroup(`case:${caseId}`, {
      type: 'messages_read',
      readBy: userId,
      senderType,
    });

    return { marked: true };
  }

  async getUnreadCount(userId: string, senderType: string) {
    if (!['employee', 'provider', 'system'].includes(senderType)) {
      throw new BadRequestException('Invalid sender type');
    }

    const otherSenderType = senderType === 'employee' ? 'provider' : 'employee';

    const caseField = senderType === 'employee' ? 'employee_id' : 'provider_id';

    const result = await this.messageRepository
      .createQueryBuilder('msg')
      .innerJoin('cases', 'c', 'msg.case_id = c.id')
      .where(`c.${caseField} = :userId`, { userId })
      .andWhere('msg.sender_type = :otherSenderType', { otherSenderType })
      .andWhere('msg.is_read = false')
      .andWhere('msg.deleted_at IS NULL')
      .getCount();

    return { unreadCount: result };
  }

  async getConversations(userId: string, senderType: string) {
    if (!['employee', 'provider', 'system'].includes(senderType)) {
      throw new BadRequestException('Invalid sender type');
    }

    const caseField = senderType === 'employee' ? 'employee_id' : 'provider_id';
    const otherSenderType = senderType === 'employee' ? 'provider' : 'employee';

    // Get all cases where the user is a participant, with the latest message
    const cases = await this.caseRepository
      .createQueryBuilder('c')
      .where(`c.${caseField} = :userId`, { userId })
      .andWhere('c.deleted_at IS NULL')
      .orderBy('c.updated_at', 'DESC')
      .getMany();

    const conversations = await Promise.all(
      cases.map(async (caseEntity) => {
        // Get the latest message for this case
        const lastMessage = await this.messageRepository.findOne({
          where: { caseId: caseEntity.id, deletedAt: IsNull() },
          order: { createdAt: 'DESC' },
        });

        // Count unread messages (messages from the other party)
        const unreadCount = await this.messageRepository
          .createQueryBuilder('msg')
          .where('msg.case_id = :caseId', { caseId: caseEntity.id })
          .andWhere('msg.sender_type = :otherSenderType', { otherSenderType })
          .andWhere('msg.is_read = false')
          .andWhere('msg.deleted_at IS NULL')
          .getCount();

        return {
          caseId: caseEntity.id,
          caseNumber: caseEntity.caseNumber,
          status: caseEntity.status,
          lastMessage: lastMessage
            ? {
                id: lastMessage.id,
                content: lastMessage.content,
                contentType: lastMessage.contentType,
                senderType: lastMessage.senderType,
                createdAt: lastMessage.createdAt,
                isRead: lastMessage.isRead,
              }
            : null,
          unreadCount,
        };
      }),
    );

    // Sort: conversations with unread messages first, then by last message date
    conversations.sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (a.unreadCount === 0 && b.unreadCount > 0) return 1;
      const aDate = a.lastMessage?.createdAt || new Date(0);
      const bDate = b.lastMessage?.createdAt || new Date(0);
      return new Date(bDate).getTime() - new Date(aDate).getTime();
    });

    return { conversations };
  }

  async joinCaseGroup(userId: string, caseId: string) {
    await this.signalRService.addUserToGroup(userId, `case:${caseId}`);
    return { joined: true };
  }

  async leaveCaseGroup(userId: string, caseId: string) {
    await this.signalRService.removeUserFromGroup(userId, `case:${caseId}`);
    return { left: true };
  }
}
