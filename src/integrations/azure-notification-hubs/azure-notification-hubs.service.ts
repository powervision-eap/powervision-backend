import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationHubsClient,
  createAppleNotification,
  createFcmV1Notification,
} from '@azure/notification-hubs';

/**
 * Azure Notification Hubs Service
 * DEV: Logs push notifications to console
 * PROD: Sends via Azure Notification Hubs (APNS + FCM)
 */
@Injectable()
export class AzureNotificationHubsService {
  private readonly logger = new Logger(AzureNotificationHubsService.name);
  private readonly isDevelopment: boolean;
  private client: NotificationHubsClient | null = null;

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('app.nodeEnv') !== 'production';

    if (!this.isDevelopment) {
      // ✅ Config centralized in azure.config.ts (azure.notificationHub.*)
      // Note: Azure Notification Hubs SDK does not support Managed Identity yet
      // Connection string is stored in Azure Key Vault — rotate regularly
      const connectionString = this.configService.get<string>(
        'azure.notificationHub.connectionString',
      );
      const hubName = this.configService.get<string>('azure.notificationHub.hubName');

      // Validate that BOTH or NEITHER are set
      if (connectionString && !hubName) {
        this.logger.warn(
          'AZURE_NOTIFICATION_HUB_CONNECTION_STRING is set but AZURE_NOTIFICATION_HUB_NAME is missing — incomplete configuration',
        );
      } else if (!connectionString && hubName) {
        this.logger.warn(
          'AZURE_NOTIFICATION_HUB_NAME is set but AZURE_NOTIFICATION_HUB_CONNECTION_STRING is missing — incomplete configuration',
        );
      }

      if (connectionString && hubName) {
        this.client = new NotificationHubsClient(connectionString, hubName);
        this.logger.log(`Connected to Notification Hub: ${hubName}`);
      } else {
        this.logger.warn('Notification Hubs not configured');
      }
    } else {
      this.logger.log('Running in development mode (console logging)');
    }
  }

  /**
   * Send push notification to a specific device
   */
  async sendToDevice(
    platform: string,
    deviceToken: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void> {
    if (this.isDevelopment || !this.client) {
      this.logger.log(`=== PUSH (DEV MODE) ===`);
      this.logger.log(`Platform: ${platform}, Token: ${deviceToken.substring(0, 20)}...`);
      this.logger.log(`Title: ${title}`);
      this.logger.log(`Body: ${body}`);
      if (data) this.logger.log(`Data: ${JSON.stringify(data)}`);
      this.logger.log('========================');
      return;
    }

    try {
      if (platform === 'ios') {
        const notification = createAppleNotification({
          body: JSON.stringify({
            aps: {
              alert: { title, body },
              sound: 'default',
              badge: 1,
            },
            ...data,
          }),
        });
        await this.client.sendNotification(notification, { deviceHandle: deviceToken });
        this.logger.log(`Push sent to iOS device`);
      } else if (platform === 'android') {
        const notification = createFcmV1Notification({
          body: JSON.stringify({
            message: {
              notification: { title, body },
              data,
            },
          }),
        });
        await this.client.sendNotification(notification, { deviceHandle: deviceToken });
        this.logger.log(`Push sent to Android device`);
      } else {
        this.logger.error(`Unsupported platform: ${platform}`);
        throw new Error(`Unsupported platform: ${platform}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send push notification: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Send push notification to a tag (e.g., employee ID)
   */
  async sendToTag(
    tag: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void> {
    if (this.isDevelopment || !this.client) {
      this.logger.log(`Push to tag '${tag}': ${title} — ${body}`);
      return;
    }

    try {
      // Send to both platforms using tag expressions
      const apnsNotification = createAppleNotification({
        body: JSON.stringify({
          aps: { alert: { title, body }, sound: 'default' },
          ...data,
        }),
      });
      await this.client.sendNotification(apnsNotification, { tagExpression: tag });

      const fcmNotification = createFcmV1Notification({
        body: JSON.stringify({
          message: { notification: { title, body }, data },
        }),
      });
      await this.client.sendNotification(fcmNotification, { tagExpression: tag });

      this.logger.log(`Push sent to tag: ${tag}`);
    } catch (error) {
      this.logger.error(`Failed to send tagged push: ${(error as Error).message}`);
    }
  }
}
