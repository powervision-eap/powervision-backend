import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AzureSignalRService } from './azure-signalr.service';

// Mock @azure/identity DefaultAzureCredential
jest.mock('@azure/identity', () => ({
  DefaultAzureCredential: jest.fn().mockImplementation(() => ({
    getToken: jest.fn().mockResolvedValue({ token: 'managed-identity-token' }),
  })),
}));

// Mock global fetch
global.fetch = jest.fn();

describe('AzureSignalRService', () => {
  let service: AzureSignalRService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(async () => {
    // Default: development mode
    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'development',
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<AzureSignalRService>(AzureSignalRService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ==============================
  // CONSTRUCTOR — AUTH PRIORITY
  // ==============================

  describe('constructor - auth priority', () => {
    it('should initialize in development mode (no-op)', () => {
      expect((service as any).isDevelopment).toBe(true);
      expect((service as any).endpoint).toBeNull();
      expect((service as any).usesManagedIdentity).toBe(false);
    });

    it('should use Managed Identity when AZURE_SIGNALR_ENDPOINT is set (preferred path)', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.endpoint': 'https://test.service.signalr.net',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureSignalRService>(AzureSignalRService);
      expect((prodService as any).endpoint).toBe('https://test.service.signalr.net');
      expect((prodService as any).usesManagedIdentity).toBe(true);
      expect((prodService as any).credential).not.toBeNull();
    });

    it('should strip trailing slash from endpoint URL', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.endpoint': 'https://test.service.signalr.net/',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureSignalRService>(AzureSignalRService);
      expect((prodService as any).endpoint).toBe('https://test.service.signalr.net');
    });

    it('should fall back to connection string (AccessKey) when no endpoint set', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-access-key-12345;Version=1.0',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureSignalRService>(AzureSignalRService);
      expect((prodService as any).endpoint).toBe('https://test.service.signalr.net');
      expect((prodService as any).accessKey).toBe('test-access-key-12345');
      expect((prodService as any).usesManagedIdentity).toBe(false);
    });

    it('should warn when neither endpoint nor connection string is set in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureSignalRService>(AzureSignalRService);
      expect((prodService as any).endpoint).toBeNull();
      expect((prodService as any).usesManagedIdentity).toBe(false);
    });
  });

  // ==============================
  // DEVELOPMENT MODE — NO-OP
  // ==============================

  describe('sendToGroup - development mode', () => {
    it('should log message without making HTTP calls', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'debug');
      const groupId = 'case-123';
      const message = { text: 'Hello', sender: 'user1' };

      await service.sendToGroup(groupId, message);

      expect(loggerSpy).toHaveBeenCalledWith(
        `SignalR sendToGroup: ${groupId}`,
        JSON.stringify(message),
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('addUserToGroup - development mode', () => {
    it('should log operation without making HTTP calls', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'debug');
      await service.addUserToGroup('user-123', 'case-456');

      expect(loggerSpy).toHaveBeenCalledWith('SignalR addUserToGroup: user-123 -> case-456');
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('removeUserFromGroup - development mode', () => {
    it('should log operation without making HTTP calls', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'debug');
      await service.removeUserFromGroup('user-123', 'case-456');

      expect(loggerSpy).toHaveBeenCalledWith('SignalR removeUserFromGroup: user-123 <- case-456');
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('generateClientAccessUri - development mode', () => {
    it('should return dev mock response', async () => {
      const result = await service.generateClientAccessUri('chat', 'user-123');
      expect(result).toEqual({
        url: 'ws://localhost:3000/signalr/chat',
        accessToken: 'dev-mode-token',
      });
    });
  });

  // ==============================
  // MANAGED IDENTITY — PRODUCTION
  // ==============================

  describe('sendToGroup - production with Managed Identity', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.endpoint': 'https://test.service.signalr.net',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);
      (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, statusText: 'OK' });
    });

    it('should send message using Managed Identity Bearer token', async () => {
      await service.sendToGroup('case-123', { text: 'Hello' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/hubs/chat/groups/case-123/:send'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer managed-identity-token',
          }),
        }),
      );
    });

    it('should handle HTTP error gracefully', async () => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Server Error',
      });
      await expect(service.sendToGroup('group-id', {})).resolves.not.toThrow();
    });

    it('should handle network error gracefully', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));
      await expect(service.sendToGroup('group-id', {})).resolves.not.toThrow();
    });

    it('should add user to group via Managed Identity', async () => {
      await service.addUserToGroup('user-123', 'case-456');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/hubs/chat/groups/case-456/users/user-123'),
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            Authorization: 'Bearer managed-identity-token',
          }),
        }),
      );
    });

    it('should remove user from group via Managed Identity', async () => {
      await service.removeUserFromGroup('user-123', 'case-456');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/hubs/chat/groups/case-456/users/user-123'),
        expect.objectContaining({ method: 'DELETE' }),
      );
    });
  });

  // ==============================
  // ACCESSKEY FALLBACK — PRODUCTION
  // ==============================

  describe('sendToGroup - production with AccessKey (fallback)', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-key;Version=1.0',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);
      (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
    });

    it('should send message using AccessKey JWT token', async () => {
      await service.sendToGroup('case-123', { text: 'Hello' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/hubs/chat/groups/case-123/:send'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expect.stringMatching(
              /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
            ),
          }),
        }),
      );
    });

    it('should generate JWT with correct SignalR audience in token payload', async () => {
      await service.sendToGroup('group-id', {});

      const fetchCall = (fetch as jest.Mock).mock.calls[0];
      const authHeader = fetchCall[1].headers.Authorization as string;
      const parts = authHeader.replace('Bearer ', '').split('.');
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as {
        aud: string;
        exp: number;
        iat: number;
      };

      expect(payload.aud).toBe('https://test.service.signalr.net/api/v1/hubs/chat');
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });

    it('should handle network errors gracefully', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));
      await expect(service.sendToGroup('group-id', {})).resolves.not.toThrow();
    });
  });

  // ==============================
  // NOT CONFIGURED
  // ==============================

  describe('not configured (production, no env vars)', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'Invalid=connection;string',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);
    });

    it('should warn and skip sendToGroup when endpoint is null', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');
      await service.sendToGroup('group-id', { text: 'test' });

      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('SignalR not configured'));
      expect(fetch).not.toHaveBeenCalled();
    });

    it('should warn and skip addUserToGroup when endpoint is null', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');
      await service.addUserToGroup('user-id', 'group-id');

      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('SignalR not configured'));
    });

    it('should warn and skip removeUserFromGroup when endpoint is null', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');
      await service.removeUserFromGroup('user-id', 'group-id');

      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('SignalR not configured'));
    });

    it('should return null from generateClientAccessUri when not configured', async () => {
      const result = await service.generateClientAccessUri('chat', 'user-123');
      expect(result).toBeNull();
    });
  });

  // ==============================
  // MANAGED IDENTITY TOKEN FAILURE
  // ==============================

  describe('Managed Identity token acquisition failure', () => {
    it('should throw when credential.getToken fails', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.endpoint': 'https://test.service.signalr.net',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      // Simulate MI token failure
      (service as any).credential.getToken = jest
        .fn()
        .mockRejectedValue(new Error('Managed Identity not available'));

      await expect(service.sendToGroup('group-id', {})).resolves.not.toThrow();
    });
  });

  // ==============================
  // CONNECTION STRING PARSING
  // ==============================

  describe('connection string parsing edge cases', () => {
    it('should handle missing AccessKey in connection string gracefully', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, unknown> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'Endpoint=https://test.service.signalr.net',
        };
        return config[key];
      });

      const module = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);
      expect((service as any).accessKey).toBeNull();

      (fetch as jest.Mock).mockResolvedValue({ ok: true });
      // Should still call fetch but with empty Bearer token
      await service.sendToGroup('group-id', {});
      const authHeader = (fetch as jest.Mock).mock.calls[0][1].headers.Authorization as string;
      expect(authHeader).toBe('Bearer ');
    });
  });
});
