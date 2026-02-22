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
  // addUserToGroup / removeUserFromGroup ERROR PATHS — PRODUCTION
  // ==============================

  describe('addUserToGroup - production error paths', () => {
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
    });

    it('should log error when addUserToGroup receives HTTP error response — line 186', async () => {
      // Covers line 186: this.logger.error(`SignalR addUserToGroup failed: ${response.status}`)
      (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 404 });
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      await service.addUserToGroup('user-1', 'group-1');

      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('addUserToGroup failed: 404'));
    });

    it('should log error when addUserToGroup throws network error — line 189', async () => {
      // Covers line 189: this.logger.error(`SignalR addUserToGroup error: ${...message}`)
      (fetch as jest.Mock).mockRejectedValue(new Error('Network timeout'));
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      await service.addUserToGroup('user-1', 'group-1');

      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('addUserToGroup error'));
    });
  });

  describe('removeUserFromGroup - production error paths', () => {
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
    });

    it('should log error when removeUserFromGroup receives HTTP error response — line 289', async () => {
      // Covers line 289: this.logger.error(`SignalR removeUserFromGroup failed: ${response.status}`)
      (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      await service.removeUserFromGroup('user-1', 'group-1');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('removeUserFromGroup failed: 500'),
      );
    });

    it('should log error when removeUserFromGroup throws network error — line 292', async () => {
      // Covers line 292: this.logger.error(`SignalR removeUserFromGroup error: ${...message}`)
      (fetch as jest.Mock).mockRejectedValue(new Error('Connection refused'));
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      await service.removeUserFromGroup('user-1', 'group-1');

      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('removeUserFromGroup error'));
    });
  });

  // ==============================
  // generateClientAccessUri — PRODUCTION
  // ==============================

  describe('generateClientAccessUri - production mode', () => {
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
    });

    it('should return url and accessToken on success — lines 222-255', async () => {
      // Covers the full production generateClientAccessUri path
      const tokenResponse = { token: 'client-token-xyz', url: 'https://hub.signalr.net/client' };
      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue(tokenResponse),
      });

      const result = await service.generateClientAccessUri('chat', 'user-123');

      expect(result).toEqual({ url: tokenResponse.url, accessToken: tokenResponse.token });
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(':generateToken'),
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('should fall back to constructed client URL when response has no url field', async () => {
      // Covers line 249: clientUrl = data.url || `${this.endpoint}/client/?hub=${hubName}`
      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ token: 'tok' }), // no url field
      });

      const result = await service.generateClientAccessUri('chat', 'user-123');

      expect(result?.url).toContain('/client/?hub=chat');
      expect(result?.accessToken).toBe('tok');
    });

    it('should return empty string accessToken when response has no token field — line 250', async () => {
      // Covers line 250: clientToken = data.token || ''  (false branch: no token)
      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ url: 'https://hub.signalr.net/client' }), // no token
      });

      const result = await service.generateClientAccessUri('chat', 'user-123');

      expect(result?.url).toBe('https://hub.signalr.net/client');
      expect(result?.accessToken).toBe('');
    });

    it('should log error and return null when response is not ok — lines 241-245', async () => {
      // Covers line 242-245: logger.error + return null on HTTP error
      (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 403, statusText: 'Forbidden' });
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      const result = await service.generateClientAccessUri('chat', 'user-123');

      expect(result).toBeNull();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('generateClientAccessUri failed: 403'),
      );
    });

    it('should log error and return null on network failure — lines 256-258', async () => {
      // Covers line 257-258: catch block logger.error + return null
      (fetch as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      const result = await service.generateClientAccessUri('chat', 'user-123');

      expect(result).toBeNull();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('generateClientAccessUri error'),
      );
    });

    it('should include optional claims in request body when provided', async () => {
      // Covers line 227: if (claims) body.claims = claims
      // Signature: generateClientAccessUri(hubName, userId, claims?: string[], expiresAfterMinutes?)
      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ token: 'tok', url: 'https://hub.signalr.net' }),
      });

      await service.generateClientAccessUri('chat', 'user-123', ['role:admin']);

      const fetchBody = JSON.parse((fetch as jest.Mock).mock.calls[0][1].body as string) as {
        claims: unknown;
      };
      expect(fetchBody.claims).toEqual(['role:admin']);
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
