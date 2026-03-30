import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SecretClient } from '@azure/keyvault-secrets';
import { DefaultAzureCredential } from '@azure/identity';

/**
 * Azure Key Vault Service
 * DEV: Uses environment variables
 * PROD: Uses Azure SecretClient with DefaultAzureCredential + in-memory cache (5min TTL)
 */
@Injectable()
export class AzureKeyVaultService implements OnModuleInit {
  private readonly logger = new Logger(AzureKeyVaultService.name);
  private readonly isDevelopment: boolean;
  private client: SecretClient | null = null;
  private readonly cache = new Map<string, { value: string; expiresAt: number }>();
  // 60s TTL — balances performance with secret rotation latency (Azure best practice)
  // For immediate rotation, call clearCache() via the /health/cache-clear endpoint
  // or integrate with Azure Event Grid SecretNearExpiry/SecretExpired events
  private readonly cacheTtlMs = 60 * 1000; // 60 seconds

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('app.nodeEnv') !== 'production';
  }

  onModuleInit() {
    if (!this.isDevelopment) {
      const vaultUrl = this.configService.get<string>('azure.keyVault.url');
      if (!vaultUrl) {
        this.logger.warn('AZURE_KEYVAULT_URL not set — Key Vault disabled');
        return;
      }

      // Validate URL format
      try {
        new URL(vaultUrl);
      } catch {
        this.logger.warn(`Invalid AZURE_KEYVAULT_URL format: ${vaultUrl} — Key Vault disabled`);
        return;
      }

      try {
        const credential = new DefaultAzureCredential();
        this.client = new SecretClient(vaultUrl, credential);
        this.logger.log(`Connected to Key Vault: ${vaultUrl}`);
      } catch (error) {
        // In production mode, re-throw initialization errors
        this.logger.error(`Failed to initialize Key Vault: ${(error as Error).message}`);
        throw error;
      }
    } else {
      this.logger.log('Running in development mode (env vars)');
    }
  }

  /**
   * Get secret — dev: env vars, prod: Key Vault with 5min cache
   */
  async getSecret(secretName: string): Promise<string | null> {
    if (this.isDevelopment) {
      return this.configService.get<string>(secretName) ?? null;
    }

    // Check cache
    const cached = this.cache.get(secretName);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    if (!this.client) {
      this.logger.warn(`Key Vault not initialized, falling back to env for: ${secretName}`);
      return this.configService.get<string>(secretName) ?? null;
    }

    try {
      const secret = await this.client.getSecret(secretName);
      const value = secret.value ?? null;
      if (value) {
        this.cache.set(secretName, {
          value,
          expiresAt: Date.now() + this.cacheTtlMs,
        });
      }
      return value;
    } catch (error) {
      this.logger.error(`Failed to get secret '${secretName}': ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Preload all secrets on startup (production bootstrap)
   */
  async loadAll(secretNames: string[]): Promise<Map<string, string>> {
    const secrets = new Map<string, string>();
    const results = await Promise.allSettled(
      secretNames.map(async (name) => ({ name, value: await this.getSecret(name) })),
    );

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.value) {
        secrets.set(result.value.name, result.value.value);
      } else if (result.status === 'rejected') {
        this.logger.error(`Failed to load secret: ${result.reason}`);
      }
    }

    this.logger.log(`Loaded ${secrets.size}/${secretNames.length} secrets`);
    return secrets;
  }

  /**
   * Clear the cache (used when rotating secrets)
   */
  clearCache(): void {
    this.cache.clear();
    this.logger.log('Secret cache cleared');
  }
}
