import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatMessage, Case } from '@/database/entities';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { AzureSignalRModule } from '@/integrations/azure-signalr/azure-signalr.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([ChatMessage, Case]), AzureSignalRModule, AuditModule],
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
