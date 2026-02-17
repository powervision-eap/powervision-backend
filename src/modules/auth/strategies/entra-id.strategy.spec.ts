import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { EntraIdStrategy } from './entra-id.strategy';
import { ConfidentialClientApplication } from '@azure/msal-node';

jest.mock('@azure/msal-node');

describe('EntraIdStrategy', () => {
  let strategy: EntraIdStrategy;
  let mockConfigService: Partial<ConfigService>;
  let mockMsalClient: jest.Mocked<ConfidentialClientApplication>;
  let mockCacheManager: { get: jest.Mock; set: jest.Mock; del: jest.Mock };

  beforeEach(async () => {
    mockMsalClient = {
      getAuthCodeUrl: jest.fn(),
      acquireTokenByCode: jest.fn(),
    } as any;

    // eslint-disable-next-line no-import-assign
    (ConfidentialClientApplication as jest.Mock) = jest.fn().mockReturnValue(mockMsalClient);

    mockCacheManager = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
    };

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: undefined,
          AZURE_AD_CLIENT_SECRET: undefined,
          AZURE_AD_TENANT_ID: undefined,
          AZURE_AD_REDIRECT_URI: undefined,
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EntraIdStrategy,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: CACHE_MANAGER, useValue: mockCacheManager },
      ],
    }).compile();

    strategy = module.get<EntraIdStrategy>(EntraIdStrategy);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should not configure when credentials are missing', () => {
      expect(ConfidentialClientApplication).not.toHaveBeenCalled();
      expect((strategy as any).msalClient).toBeNull();
    });

    it('should configure when all credentials are provided', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
          AZURE_AD_REDIRECT_URI: 'https://app.powervision.com/auth/callback',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);

      expect(ConfidentialClientApplication).toHaveBeenCalledWith({
        auth: {
          clientId: 'client-id-123',
          clientSecret: 'client-secret-456',
          authority: 'https://login.microsoftonline.com/tenant-id-789',
        },
      });
      expect((configuredStrategy as any).msalClient).toBeDefined();
    });

    it('should use default redirect URI if not provided', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
          AZURE_AD_REDIRECT_URI: undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);

      expect((configuredStrategy as any).redirectUri).toBe(
        'http://localhost:3000/api/auth/entra/callback',
      );
    });
  });

  describe('isConfigured', () => {
    it('should return false when not configured', () => {
      expect(strategy.isConfigured()).toBe(false);
    });

    it('should return true when configured', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);

      expect(configuredStrategy.isConfigured()).toBe(true);
    });
  });

  describe('getAuthorizationUrl', () => {
    it('should throw error when not configured', async () => {
      await expect(strategy.getAuthorizationUrl()).rejects.toThrow('Entra ID not configured');
    });

    it('should return authorization URL when configured', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
          AZURE_AD_REDIRECT_URI: 'https://app.powervision.com/auth/callback',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockAuthUrl =
        'https://login.microsoftonline.com/tenant-id-789/oauth2/v2.0/authorize?...';
      mockMsalClient.getAuthCodeUrl.mockResolvedValue(mockAuthUrl);

      const result = await configuredStrategy.getAuthorizationUrl();

      expect(mockMsalClient.getAuthCodeUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          scopes: ['openid', 'profile', 'email', 'User.Read'],
          redirectUri: 'https://app.powervision.com/auth/callback',
          state: expect.any(String),
        }),
      );
      expect(mockCacheManager.set).toHaveBeenCalledWith(
        expect.stringMatching(/^entra:state:/),
        '1',
        300_000,
      );
      expect(result).toBe(mockAuthUrl);
    });
  });

  describe('exchangeCode', () => {
    it('should throw error when not configured', async () => {
      await expect(strategy.exchangeCode('auth-code-123')).rejects.toThrow(
        'Entra ID not configured',
      );
    });

    it('should exchange authorization code for token payload', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
          AZURE_AD_REDIRECT_URI: 'https://app.powervision.com/auth/callback',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockResponse = {
        idTokenClaims: {
          oid: 'azure-object-id-123',
          email: 'user@company.com',
          name: 'John Doe',
          preferred_username: 'john.doe@company.com',
        },
      };

      mockMsalClient.acquireTokenByCode.mockResolvedValue(mockResponse as any);

      const result = await configuredStrategy.exchangeCode('auth-code-123');

      expect(mockMsalClient.acquireTokenByCode).toHaveBeenCalledWith({
        code: 'auth-code-123',
        scopes: ['openid', 'profile', 'email', 'User.Read'],
        redirectUri: 'https://app.powervision.com/auth/callback',
      });
      expect(result).toEqual({
        oid: 'azure-object-id-123',
        email: 'user@company.com',
        name: 'John Doe',
        preferred_username: 'john.doe@company.com',
      });
    });

    it('should fallback to sub if oid is missing', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockResponse = {
        idTokenClaims: {
          sub: 'subject-id-456',
          email: 'user@company.com',
          name: 'Jane Smith',
          preferred_username: 'jane.smith@company.com',
        },
      };

      mockMsalClient.acquireTokenByCode.mockResolvedValue(mockResponse as any);

      const result = await configuredStrategy.exchangeCode('auth-code-456');

      expect(result.oid).toBe('subject-id-456');
    });

    it('should fallback to preferred_username if email is missing', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockResponse = {
        idTokenClaims: {
          oid: 'azure-object-id-789',
          preferred_username: 'admin@company.com',
          name: 'Admin User',
        },
      };

      mockMsalClient.acquireTokenByCode.mockResolvedValue(mockResponse as any);

      const result = await configuredStrategy.exchangeCode('auth-code-789');

      expect(result.email).toBe('admin@company.com');
      expect(result.preferred_username).toBe('admin@company.com');
    });

    it('should handle empty name claim', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockResponse = {
        idTokenClaims: {
          oid: 'azure-object-id-999',
          email: 'user@company.com',
          preferred_username: 'user@company.com',
        },
      };

      mockMsalClient.acquireTokenByCode.mockResolvedValue(mockResponse as any);

      const result = await configuredStrategy.exchangeCode('auth-code-999');

      expect(result.name).toBe('');
    });

    it('should handle empty preferred_username claim', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          AZURE_AD_CLIENT_ID: 'client-id-123',
          AZURE_AD_CLIENT_SECRET: 'client-secret-456',
          AZURE_AD_TENANT_ID: 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          EntraIdStrategy,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: CACHE_MANAGER, useValue: mockCacheManager },
        ],
      }).compile();

      const configuredStrategy = module.get<EntraIdStrategy>(EntraIdStrategy);
      (configuredStrategy as any).msalClient = mockMsalClient;

      const mockResponse = {
        idTokenClaims: {
          oid: 'azure-object-id-888',
          email: 'user@company.com',
          name: 'Test User',
        },
      };

      mockMsalClient.acquireTokenByCode.mockResolvedValue(mockResponse as any);

      const result = await configuredStrategy.exchangeCode('auth-code-888');

      expect(result.preferred_username).toBe('');
    });
  });
});
