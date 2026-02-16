import { Module } from '@nestjs/common';
import { AzureNotificationHubsService } from './azure-notification-hubs.service';

@Module({
  providers: [AzureNotificationHubsService],
  exports: [AzureNotificationHubsService],
})
export class AzureNotificationHubsModule {}
