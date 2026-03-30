import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AzureKeyVaultService } from './azure-keyvault.service';
import { SecretClient } from '@azure/keyvault-secrets';
import { DefaultAzureCredential } from '@azure/identity';

jest.mock('@azure/keyvault-secrets');
jest.mock('@azure/identity');

describe('AzureKeyVaultService', () => {
  let service: AzureKeyVaultService;
  let mockConfigService: Partial<ConfigService>;
  let mockSecretClient: jest.Mocked<SecretClient>;

  beforeEach(async () => {
    mockSecretClient = {
      getSecret: jest.fn(),
    } as any;

    // eslint-disable-next-line no-import-assign
    (SecretClient as jest.Mock) = jest.fn().mockReturnValue(mockSecretClient);
    // eslint-disable-next-line no-import-assign
    (DefaultAzureCredential as jest.Mock) = jest.fn();

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
          TEST_SECRET: 'dev-secret-value',
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<AzureKeyVaultService>(AzureKeyVaultService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize in development mode', () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('app.nodeEnv');
      expect(SecretClient).not.toHaveBeenCalled();
    });
  });

  describe('onModuleInit', () => {
    it('should skip initialization in development mode', async () => {
      await service.onModuleInit();

      expect(SecretClient).not.toHaveBeenCalled();
      expect(DefaultAzureCredential).not.toHaveBeenCalled();
    });

    it('should initialize SecretClient in production mode with vault URL', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      await prodService.onModuleInit();

      expect(DefaultAzureCredential).toHaveBeenCalled();
      expect(SecretClient).toHaveBeenCalledWith(
        'https://test-vault.vault.azure.net/',
        expect.any(Object),
      );
    });

    it('should warn when vault URL is missing in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      await prodService.onModuleInit();

      expect(SecretClient).not.toHaveBeenCalled();
    });

    it('should warn when vault URL format is invalid in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'invalid-url-format',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      await prodService.onModuleInit();

      expect(SecretClient).not.toHaveBeenCalled();
    });

    it('should re-throw error when SecretClient initialization fails in production', async () => {
      // Mock credential to throw error before service creation
      (DefaultAzureCredential as jest.Mock).mockImplementation(() => {
        throw new Error('Credential initialization failed');
      });

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureKeyVaultService>(AzureKeyVaultService);

      expect(() => prodService.onModuleInit()).toThrow('Credential initialization failed');
    });
  });

  describe('getSecret - development mode', () => {
    it('should return secret from environment variables', async () => {
      const result = await service.getSecret('TEST_SECRET');

      expect(mockConfigService.get).toHaveBeenCalledWith('TEST_SECRET');
      expect(result).toBe('dev-secret-value');
    });

    it('should return null if secret not found in env', async () => {
      const result = await service.getSecret('MISSING_SECRET');

      expect(result).toBeNull();
    });
  });

  describe('getSecret - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      (service as any).client = mockSecretClient;
      await service.onModuleInit();
    });

    it('should fetch secret from Key Vault', async () => {
      mockSecretClient.getSecret.mockResolvedValue({ value: 'vault-secret-value' } as any);

      const result = await service.getSecret('TEST_SECRET');

      expect(mockSecretClient.getSecret).toHaveBeenCalledWith('TEST_SECRET');
      expect(result).toBe('vault-secret-value');
    });

    it('should cache secret for 60 seconds', async () => {
      mockSecretClient.getSecret.mockResolvedValue({ value: 'vault-secret-value' } as any);

      const result1 = await service.getSecret('TEST_SECRET');
      const result2 = await service.getSecret('TEST_SECRET');

      expect(mockSecretClient.getSecret).toHaveBeenCalledTimes(1);
      expect(result1).toBe('vault-secret-value');
      expect(result2).toBe('vault-secret-value');
    });

    it('should refetch secret after cache expiry', async () => {
      mockSecretClient.getSecret.mockResolvedValue({ value: 'vault-secret-value' } as any);

      // First call
      await service.getSecret('TEST_SECRET');

      // Manually expire cache
      const cache = (service as any).cache;
      const cached = cache.get('TEST_SECRET');
      cached.expiresAt = Date.now() - 1000;

      // Second call should refetch
      await service.getSecret('TEST_SECRET');

      expect(mockSecretClient.getSecret).toHaveBeenCalledTimes(2);
    });

    it('should return null if secret not found in Key Vault', async () => {
      mockSecretClient.getSecret.mockResolvedValue({ value: null } as any);

      const result = await service.getSecret('MISSING_SECRET');

      expect(result).toBeNull();
    });

    it('should handle Key Vault errors gracefully', async () => {
      mockSecretClient.getSecret.mockRejectedValue(new Error('Access denied'));

      const result = await service.getSecret('TEST_SECRET');

      expect(result).toBeNull();
    });

    it('should fallback to env vars if Key Vault not initialized', async () => {
      (service as any).client = null;

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          TEST_SECRET: 'fallback-value',
        };
        return config[key];
      });

      const result = await service.getSecret('TEST_SECRET');

      expect(result).toBe('fallback-value');
    });

    it('should return null from fallback when env var is also missing', async () => {
      (service as any).client = null;

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
        };
        return config[key];
      });

      const result = await service.getSecret('MISSING_SECRET');

      expect(result).toBeNull();
    });
  });

  describe('loadAll', () => {
    it('should load all secrets and return a map', async () => {
      mockSecretClient.getSecret
        .mockResolvedValueOnce({ value: 'secret1-value' } as any)
        .mockResolvedValueOnce({ value: 'secret2-value' } as any)
        .mockResolvedValueOnce({ value: null } as any);

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      (service as any).client = mockSecretClient;
      await service.onModuleInit();

      const secrets = await service.loadAll(['SECRET1', 'SECRET2', 'MISSING_SECRET']);

      expect(secrets.size).toBe(2);
      expect(secrets.get('SECRET1')).toBe('secret1-value');
      expect(secrets.get('SECRET2')).toBe('secret2-value');
      expect(secrets.has('MISSING_SECRET')).toBe(false);
    });

    it('should load secrets from env in development mode', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
          SECRET1: 'dev-secret1',
          SECRET2: 'dev-secret2',
        };
        return config[key];
      });

      const secrets = await service.loadAll(['SECRET1', 'SECRET2', 'MISSING_SECRET']);

      expect(secrets.size).toBe(2);
      expect(secrets.get('SECRET1')).toBe('dev-secret1');
      expect(secrets.get('SECRET2')).toBe('dev-secret2');
    });

    it('should handle rejected promises during loadAll', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      (service as any).client = mockSecretClient;
      await service.onModuleInit();

      // Spy on getSecret and make it reject for one call
      const getSecretSpy = jest.spyOn(service, 'getSecret');
      getSecretSpy
        .mockResolvedValueOnce('secret1-value')
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce('secret3-value');

      const secrets = await service.loadAll(['SECRET1', 'SECRET2', 'SECRET3']);

      expect(secrets.size).toBe(2);
      expect(secrets.get('SECRET1')).toBe('secret1-value');
      expect(secrets.get('SECRET3')).toBe('secret3-value');
      expect(secrets.has('SECRET2')).toBe(false);

      getSecretSpy.mockRestore();
    });
  });

  describe('clearCache', () => {
    it('should clear the secret cache', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.keyVault.url': 'https://test-vault.vault.azure.net/',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureKeyVaultService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureKeyVaultService>(AzureKeyVaultService);
      (service as any).client = mockSecretClient;
      await service.onModuleInit();

      mockSecretClient.getSecret.mockResolvedValue({ value: 'cached-value' } as any);

      // Fetch and cache
      await service.getSecret('TEST_SECRET');
      expect(mockSecretClient.getSecret).toHaveBeenCalledTimes(1);

      // Clear cache
      service.clearCache();

      // Fetch again should call Key Vault again
      await service.getSecret('TEST_SECRET');
      expect(mockSecretClient.getSecret).toHaveBeenCalledTimes(2);
    });
  });
});
