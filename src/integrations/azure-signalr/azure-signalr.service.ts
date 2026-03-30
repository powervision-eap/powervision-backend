import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DefaultAzureCredential } from '@azure/identity';
import * as crypto from 'crypto';

/**
 * Azure SignalR Service — Server-side messaging via REST API
 * DEV: No-op (logs operations)
 * PROD: Uses Azure SignalR REST API
 *
 * ✅ Azure MCP Best Practice: Managed Identity authentication via DefaultAzureCredential
 * Auth priority:
 *   1. AZURE_SIGNALR_ENDPOINT + DefaultAzureCredential (preferred — Managed Identity)
 *   2. AZURE_SIGNALR_CONNECTION_STRING (fallback — AccessKey, for local dev / disableLocalAuth=false)
 *
 * Required RBAC: SignalR Service Owner on the SignalR resource
 * Grant: az role assignment create --role "SignalR Service Owner" \
 *          --assignee <workload-identity-client-id> --scope <signalr-id>
 *
 * SignalR REST API: POST /api/v1/hubs/{hubName}/groups/{group}/:send
 */
@Injectable()
export class AzureSignalRService {
  private readonly logger = new Logger(AzureSignalRService.name);
  private readonly isDevelopment: boolean;
  private endpoint: string | null = null;
  private accessKey: string | null = null;
  private readonly usesManagedIdentity: boolean;
  private credential: DefaultAzureCredential | null = null;

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('app.nodeEnv') !== 'production';

    if (!this.isDevelopment) {
      // ✅ Priority 1: Managed Identity via endpoint URL (best practice)
      const endpoint = this.configService.get<string>('azure.signalR.endpoint');
      if (endpoint) {
        this.endpoint = endpoint.replace(/\/$/, ''); // Strip trailing slash
        this.credential = new DefaultAzureCredential();
        this.usesManagedIdentity = true;
        this.logger.log(`Connected to Azure SignalR via Managed Identity: ${this.endpoint}`);
        return;
      }

      // ⚠️ Fallback: AccessKey via connection string (local dev / disableLocalAuth=false envs)
      const connectionString = this.configService.get<string>('azure.signalR.connectionString');
      if (connectionString) {
        this.parseConnectionString(connectionString);
        this.usesManagedIdentity = false;
        this.logger.warn(
          'SignalR using AccessKey (connection string) — migrate to Managed Identity via AZURE_SIGNALR_ENDPOINT',
        );
        return;
      }

      this.usesManagedIdentity = false;
      this.logger.warn(
        'Neither AZURE_SIGNALR_ENDPOINT nor AZURE_SIGNALR_CONNECTION_STRING set — SignalR disabled',
      );
    } else {
      this.usesManagedIdentity = false;
      this.logger.log('Running in development mode (no-op)');
    }
  }

  private parseConnectionString(connStr: string) {
    const endpointMatch = connStr.match(/Endpoint=(https?:\/\/[^;]+)/i);
    const keyMatch = connStr.match(/AccessKey=([^;]+)/i);
    this.endpoint = endpointMatch ? endpointMatch[1].replace(/\/$/, '') : null;
    this.accessKey = keyMatch ? keyMatch[1] : null;

    if (!this.endpoint || !this.accessKey) {
      this.logger.warn('Invalid SignalR connection string format — missing Endpoint or AccessKey');
    }
  }

  /**
   * Get an authorization token for the SignalR REST API
   * ✅ Uses Managed Identity (DefaultAzureCredential) when available
   * Falls back to HMAC-SHA256 AccessKey JWT for legacy environments
   */
  private async getAuthToken(audience: string): Promise<string> {
    // ✅ Managed Identity path — get Azure AD token scoped to SignalR
    if (this.usesManagedIdentity && this.credential) {
      try {
        const tokenResponse = await this.credential.getToken('https://signalr.azure.com/.default');
        return tokenResponse.token;
      } catch (error) {
        this.logger.error(`Managed Identity token acquisition failed: ${(error as Error).message}`);
        throw error;
      }
    }

    // ⚠️ Legacy AccessKey path
    return this.generateAccessKeyToken(audience);
  }

  /**
   * Generate a JWT using AccessKey (legacy / fallback)
   * @deprecated Use Managed Identity (DefaultAzureCredential) instead
   */
  private generateAccessKeyToken(audience: string): string {
    if (!this.accessKey) {
      this.logger.warn('generateAccessKeyToken called but accessKey is not set');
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
      const hubAudience = `${this.endpoint}/api/v1/hubs/chat`;
      const url = `${hubAudience}/groups/${encodeURIComponent(groupId)}/:send?api-version=2022-11-01`;
      const token = await this.getAuthToken(hubAudience);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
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
      const hubAudience = `${this.endpoint}/api/v1/hubs/chat`;
      const url = `${hubAudience}/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}?api-version=2022-11-01`;
      const token = await this.getAuthToken(hubAudience);

      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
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
   * Generate a client access URI for SignalR Serverless mode
   * ✅ Azure MCP Best Practice: Client gets access token from backend negotiate endpoint
   * The web/mobile client calls GET /api/signalr/negotiate → receives { url, accessToken }
   * Then connects: new HubConnectionBuilder().withUrl(url, { accessTokenFactory: () => accessToken })
   *
   * Uses Managed Identity when AZURE_SIGNALR_ENDPOINT is set (preferred)
   * Falls back to AccessKey JWT for legacy envs
   */
  async generateClientAccessUri(
    hubName: string,
    userId: string,
    claims?: string[],
    expiresAfterMinutes = 60,
  ): Promise<{ url: string; accessToken: string } | null> {
    if (this.isDevelopment) {
      // In dev: return a mock response for local testing
      this.logger.debug(`SignalR generateClientAccessUri (dev): hub=${hubName}, user=${userId}`);
      return {
        url: `ws://localhost:3000/signalr/${hubName}`,
        accessToken: 'dev-mode-token',
      };
    }

    if (!this.endpoint) {
      this.logger.warn('SignalR not configured — generateClientAccessUri skipped');
      return null;
    }

    try {
      // Management API: generate client access URL
      const url = `${this.endpoint}/api/v1/hubs/${encodeURIComponent(hubName)}/:generateToken?api-version=2022-11-01`;
      const exp = Math.floor(Date.now() / 1000) + expiresAfterMinutes * 60;
      const body: Record<string, unknown> = { userId, minutesToExpire: expiresAfterMinutes };
      if (claims) body.claims = claims;

      const serverAudience = `${this.endpoint}/api/v1/hubs/${hubName}`;
      const serverToken = await this.getAuthToken(serverAudience);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serverToken}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        this.logger.error(
          `SignalR generateClientAccessUri failed: ${response.status} ${response.statusText}`,
        );
        return null;
      }

      const data = (await response.json()) as { token?: string; baseUrl?: string; url?: string };
      const clientUrl = data.url || `${this.endpoint}/client/?hub=${hubName}`;
      const clientToken = data.token || '';

      this.logger.debug(
        `SignalR client access URI generated for user: ${userId}, hub: ${hubName}, exp: ${exp}`,
      );
      return { url: clientUrl, accessToken: clientToken };
    } catch (error) {
      this.logger.error(`SignalR generateClientAccessUri error: ${(error as Error).message}`);
      return null;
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
      const hubAudience = `${this.endpoint}/api/v1/hubs/chat`;
      const url = `${hubAudience}/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}?api-version=2022-11-01`;
      const token = await this.getAuthToken(hubAudience);

      const response = await fetch(url, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        this.logger.error(`SignalR removeUserFromGroup failed: ${response.status}`);
      }
    } catch (error) {
      this.logger.error(`SignalR removeUserFromGroup error: ${(error as Error).message}`);
    }
  }
}
