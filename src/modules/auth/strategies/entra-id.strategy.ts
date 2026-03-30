import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { ConfidentialClientApplication } from '@azure/msal-node';
import * as crypto from 'crypto';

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

  constructor(
    private readonly configService: ConfigService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {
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

    // Generate CSRF state nonce and cache with 5-min TTL
    const state = crypto.randomBytes(32).toString('hex');
    await this.cacheManager.set(`entra:state:${state}`, '1', 300_000);

    return this.msalClient.getAuthCodeUrl({
      scopes: this.scopes,
      redirectUri: this.redirectUri,
      state,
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
    const claims = response.idTokenClaims as Record<string, unknown>;

    return {
      oid: (claims.oid || claims.sub) as string,
      email: (claims.email || claims.preferred_username) as string,
      name: (claims.name as string) || '',
      preferred_username: (claims.preferred_username as string) || '',
    };
  }
}
