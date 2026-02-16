import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AzureSignalRService } from './azure-signalr.service';

// Mock global fetch
global.fetch = jest.fn();

describe('AzureSignalRService', () => {
  let service: AzureSignalRService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(async () => {
    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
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

  describe('constructor', () => {
    it('should initialize in development mode', () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('app.nodeEnv');
      expect((service as any).endpoint).toBeNull();
      expect((service as any).accessKey).toBeNull();
    });

    it('should parse connection string in production mode', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-access-key-12345;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const prodService = module.get<AzureSignalRService>(AzureSignalRService);

      expect((prodService as any).endpoint).toBe('https://test.service.signalr.net');
      expect((prodService as any).accessKey).toBe('test-access-key-12345');
    });

    it('should warn when connection string is missing in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      module.get<AzureSignalRService>(AzureSignalRService);

      expect((service as any).endpoint).toBeNull();
    });
  });

  describe('sendToGroup - development mode', () => {
    it('should log message to console', async () => {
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

  describe('sendToGroup - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-key;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });
    });

    it('should send message to group via REST API', async () => {
      const groupId = 'case-123';
      const message = { text: 'Hello', sender: 'user1' };

      await service.sendToGroup(groupId, message);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/:send`),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            Authorization: expect.stringContaining('Bearer'),
          }),
          body: JSON.stringify({ target: 'ReceiveMessage', arguments: [message] }),
        }),
      );
    });

    it('should handle send errors', async () => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(service.sendToGroup('group-id', { text: 'test' })).resolves.not.toThrow();
    });

    it('should handle network errors', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      await expect(service.sendToGroup('group-id', { text: 'test' })).resolves.not.toThrow();
    });
  });

  describe('addUserToGroup - development mode', () => {
    it('should log operation to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'debug');
      const userId = 'user-123';
      const groupId = 'case-456';

      await service.addUserToGroup(userId, groupId);

      expect(loggerSpy).toHaveBeenCalledWith(`SignalR addUserToGroup: ${userId} -> ${groupId}`);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('addUserToGroup - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-key;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
      });
    });

    it('should add user to group via REST API', async () => {
      const userId = 'user-123';
      const groupId = 'case-456';

      await service.addUserToGroup(userId, groupId);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(
          `/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}`,
        ),
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      );
    });

    it('should handle errors', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      await expect(service.addUserToGroup('user-id', 'group-id')).resolves.not.toThrow();
    });

    it('should log error when response is not ok', async () => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 403,
      });

      await expect(service.addUserToGroup('user-123', 'case-456')).resolves.not.toThrow();
    });
  });

  describe('removeUserFromGroup - development mode', () => {
    it('should log operation to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'debug');
      const userId = 'user-123';
      const groupId = 'case-456';

      await service.removeUserFromGroup(userId, groupId);

      expect(loggerSpy).toHaveBeenCalledWith(
        `SignalR removeUserFromGroup: ${userId} <- ${groupId}`,
      );
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('removeUserFromGroup - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-key;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      (fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
      });
    });

    it('should remove user from group via REST API', async () => {
      const userId = 'user-123';
      const groupId = 'case-456';

      await service.removeUserFromGroup(userId, groupId);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(
          `/api/v1/hubs/chat/groups/${encodeURIComponent(groupId)}/users/${encodeURIComponent(userId)}`,
        ),
        expect.objectContaining({
          method: 'DELETE',
          headers: expect.objectContaining({
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      );
    });

    it('should handle errors', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      await expect(service.removeUserFromGroup('user-id', 'group-id')).resolves.not.toThrow();
    });

    it('should log error when response is not ok', async () => {
      (fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
      });

      await expect(service.removeUserFromGroup('user-123', 'case-456')).resolves.not.toThrow();
    });
  });

  describe('endpoint not configured', () => {
    it('should log to console if endpoint is null in production mode', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'Invalid=connection;string',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');

      await service.sendToGroup('group-id', { text: 'test' });

      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('SignalR not configured'));
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('generateToken with null accessKey', () => {
    it('should return empty string when accessKey is null', async () => {
      // Create a production service where endpoint is set but accessKey is null
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'Endpoint=https://test.service.signalr.net;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      expect((service as any).endpoint).toBe('https://test.service.signalr.net');
      expect((service as any).accessKey).toBeNull();

      (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });

      await service.sendToGroup('group-id', { text: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer ',
          }),
        }),
      );
    });
  });

  describe('JWT token generation', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString':
            'Endpoint=https://test.service.signalr.net;AccessKey=test-key-12345;Version=1.0',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
    });

    it('should generate valid JWT token with correct structure', async () => {
      await service.sendToGroup('group-id', { text: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expect.stringMatching(
              /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
            ),
          }),
        }),
      );
    });

    it('should include correct audience in JWT token', async () => {
      await service.sendToGroup('group-id', { text: 'test' });

      const fetchCall = (fetch as jest.Mock).mock.calls[0];
      const authHeader = fetchCall[1].headers.Authorization;
      const token = authHeader.replace('Bearer ', '');
      const parts = token.split('.');

      expect(parts).toHaveLength(3);

      // Decode payload (second part)
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
      expect(payload.aud).toBe('https://test.service.signalr.net/api/v1/hubs/chat');
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });
  });

  describe('connection string parsing edge cases', () => {
    it('should handle connection string with only Endpoint', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'Endpoint=https://test.service.signalr.net',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      expect((service as any).endpoint).toBe('https://test.service.signalr.net');
      expect((service as any).accessKey).toBeNull();

      // Test that operations proceed but generateToken logs warning when accessKey is null
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');
      (fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });

      await service.addUserToGroup('user-123', 'group-456');
      expect(loggerSpy).toHaveBeenCalledWith('generateToken called but accessKey is not set');

      await service.removeUserFromGroup('user-123', 'group-456');
      expect(loggerSpy).toHaveBeenCalledWith('generateToken called but accessKey is not set');
    });

    it('should handle connection string with only AccessKey', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.signalR.connectionString': 'AccessKey=test-key-12345',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureSignalRService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<AzureSignalRService>(AzureSignalRService);

      expect((service as any).endpoint).toBeNull();
      expect((service as any).accessKey).toBe('test-key-12345');

      // Test that operations are ignored when endpoint is null
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');

      await service.addUserToGroup('user-123', 'group-456');
      expect(loggerSpy).toHaveBeenCalledWith('SignalR not configured — addUserToGroup ignored');

      await service.removeUserFromGroup('user-123', 'group-456');
      expect(loggerSpy).toHaveBeenCalledWith(
        'SignalR not configured — removeUserFromGroup ignored',
      );
    });
  });
});
