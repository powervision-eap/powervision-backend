import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConfidentialClientApplication } from '@azure/msal-node';

export interface EntraIdTokenPayload {
  oid: string; // Azure object ID
  email: string;
  name: string;
  preferred_username: string;
}

/**
 * Entra ID (Azure AD) authentication for CMS staff SSO
 * Uses MSAL Node for OIDC authorization code flow
 */
@Injectable()
export class EntraIdStrategy {
  private readonly logger = new Logger(EntraIdStrategy.name);
  private msalClient: ConfidentialClientApplication | null = null;
  private readonly redirectUri: string;
  private readonly scopes = ['openid', 'profile', 'email', 'User.Read'];

  constructor(private readonly configService: ConfigService) {
    const clientId = this.configService.get<string>('AZURE_AD_CLIENT_ID');
    const clientSecret = this.configService.get<string>('AZURE_AD_CLIENT_SECRET');
    const tenantId = this.configService.get<string>('AZURE_AD_TENANT_ID');
    this.redirectUri =
      this.configService.get<string>('AZURE_AD_REDIRECT_URI') ||
      'http://localhost:3000/api/auth/entra/callback';

    if (clientId && clientSecret && tenantId) {
      this.msalClient = new ConfidentialClientApplication({
        auth: {
          clientId,
          clientSecret,
          authority: `https://login.microsoftonline.com/${tenantId}`,
        },
      });
      this.logger.log('Entra ID strategy initialized');
    } else {
      this.logger.warn('Entra ID not configured — SSO disabled');
    }
  }

  isConfigured(): boolean {
    return this.msalClient !== null;
  }

  async getAuthorizationUrl(): Promise<string> {
    if (!this.msalClient) {
      throw new Error('Entra ID not configured');
    }

    return this.msalClient.getAuthCodeUrl({
      scopes: this.scopes,
      redirectUri: this.redirectUri,
    });
  }

  async exchangeCode(code: string): Promise<EntraIdTokenPayload> {
    if (!this.msalClient) {
      throw new Error('Entra ID not configured');
    }

    const response = await this.msalClient.acquireTokenByCode({
      code,
      scopes: this.scopes,
      redirectUri: this.redirectUri,
    });
    const claims = response.idTokenClaims as Record<string, any>;

    return {
      oid: claims.oid || claims.sub,
      email: claims.email || claims.preferred_username,
      name: claims.name || '',
      preferred_username: claims.preferred_username || '',
    };
  }
}
