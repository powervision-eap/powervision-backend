import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * Azure SignalR Service — Server-side messaging via REST API
 * DEV: No-op (logs operations)
 * PROD: Uses Azure SignalR REST API for negotiate, send to group/user
 *
 * SignalR REST API: POST /api/v1/hubs/{hubName}/groups/{group}/:send
 */
@Injectable()
export class AzureSignalRService {
  private readonly logger = new Logger(AzureSignalRService.name);
  private readonly isDevelopment: boolean;
  private readonly connectionString: string | undefined;
  private endpoint: string | null = null;
  private accessKey: string | null = null;

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('app.nodeEnv') !== 'production';
    this.connectionString = this.configService.get<string>('azure.signalR.connectionString');

    if (!this.isDevelopment && this.connectionString) {
      this.parseConnectionString(this.connectionString);
      this.logger.log(`Connected to Azure SignalR: ${this.endpoint}`);
    } else if (this.isDevelopment) {
      this.logger.log('Running in development mode (no-op)');
    } else {
      this.logger.warn('AZURE_SIGNALR_CONNECTION_STRING not set — SignalR disabled');
    }
  }

  private parseConnectionString(connStr: string) {
    const endpointMatch = connStr.match(/Endpoint=(https?:\/\/[^;]+)/i);
    const keyMatch = connStr.match(/AccessKey=([^;]+)/i);
    this.endpoint = endpointMatch ? endpointMatch[1] : null;
    this.accessKey = keyMatch ? keyMatch[1] : null;

    if (!this.endpoint || !this.accessKey) {
      this.logger.warn('Invalid SignalR connection string format — missing Endpoint or AccessKey');
    }
  }

  /**
   * Send message to a group
   */
  async sendToGroup(groupId: string, message: unknown): Promise<void> {
    if (this.isDevelopment) {
      this.logger.debug(`SignalR sendToGroup: ${groupId}`, JSON.stringify(message));
      return;
    }

    if (!this.endpoint) {
      this.logger.warn('SignalR not configured — sendToGroup ignored');
      return;
    }

    try {
      const url = `${this.endpoint}/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/:send?api-version=2022-11-01`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.generateToken(`${this.endpoint}/api/v1/hubs/chat`)}`,
        },
        body: JSON.stringify({ target: 'ReceiveMessage', arguments: [message] }),
      });

      if (!response.ok) {
        this.logger.error(`SignalR sendToGroup failed: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      this.logger.error(`SignalR sendToGroup error: ${(error as Error).message}`);
    }
  }

  /**
   * Add user to a group
   */
  async addUserToGroup(userId: string, groupId: string): Promise<void> {
    if (this.isDevelopment) {
      this.logger.debug(`SignalR addUserToGroup: ${userId} -> ${groupId}`);
      return;
    }

    if (!this.endpoint) {
      this.logger.warn('SignalR not configured — addUserToGroup ignored');
      return;
    }

    try {
      const url = `${this.endpoint}/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}?api-version=2022-11-01`;
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${this.generateToken(`${this.endpoint}/api/v1/hubs/chat`)}`,
        },
      });

      if (!response.ok) {
        this.logger.error(`SignalR addUserToGroup failed: ${response.status}`);
      }
    } catch (error) {
      this.logger.error(`SignalR addUserToGroup error: ${(error as Error).message}`);
    }
  }

  /**
   * Remove user from a group
   */
  async removeUserFromGroup(userId: string, groupId: string): Promise<void> {
    if (this.isDevelopment) {
      this.logger.debug(`SignalR removeUserFromGroup: ${userId} <- ${groupId}`);
      return;
    }

    if (!this.endpoint) {
      this.logger.warn('SignalR not configured — removeUserFromGroup ignored');
      return;
    }

    try {
      const url = `${this.endpoint}/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}?api-version=2022-11-01`;
      const response = await fetch(url, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${this.generateToken(`${this.endpoint}/api/v1/hubs/chat`)}`,
        },
      });

      if (!response.ok) {
        this.logger.error(`SignalR removeUserFromGroup failed: ${response.status}`);
      }
    } catch (error) {
      this.logger.error(`SignalR removeUserFromGroup error: ${(error as Error).message}`);
    }
  }

  /**
   * Generate a JWT access token for SignalR REST API
   * Uses HMAC-SHA256 to sign JWTs with the AccessKey
   */
  private generateToken(audience: string): string {
    if (!this.accessKey) {
      this.logger.warn('generateToken called but accessKey is not set');
      return '';
    }

    const now = Math.floor(Date.now() / 1000);
    const exp = now + 3600; // 1 hour

    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ aud: audience, exp, iat: now })).toString(
      'base64url',
    );
    const signature = crypto
      .createHmac('sha256', this.accessKey)
      .update(`${header}.${payload}`)
      .digest('base64url');

    return `${header}.${payload}.${signature}`;
  }
}
