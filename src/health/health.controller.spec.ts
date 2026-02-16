import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { getQueueToken } from '@nestjs/bullmq';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';
import { HttpStatus } from '@nestjs/common';

describe('HealthController', () => {
  let controller: HealthController;
  let dataSource: DataSource;
  let cacheManager: any;
  let emailQueue: any;
  let mockReply: any;

  beforeEach(async () => {
    mockReply = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DataSource,
          useValue: {
            query: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'app.version') return '0.1.0';
              if (key === 'app.nodeEnv') return 'test';
              return undefined;
            }),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            set: jest.fn(),
            get: jest.fn(),
          },
        },
        {
          provide: getQueueToken('email'),
          useValue: {
            getJobCounts: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    dataSource = module.get<DataSource>(DataSource);
    cacheManager = module.get(CACHE_MANAGER);
    emailQueue = module.get(getQueueToken('email'));
  });

  describe('health', () => {
    it('should return basic health status', () => {
      const result = controller.health();

      expect(result).toHaveProperty('status', 'healthy');
      expect(result).toHaveProperty('timestamp');
      expect(result).toHaveProperty('version');
      expect(result).toHaveProperty('uptime');
    });

    it('should return valid timestamp in ISO format', () => {
      const result = controller.health();
      const timestamp = new Date(result.timestamp);

      expect(timestamp.toISOString()).toBe(result.timestamp);
    });

    it('should return uptime in seconds', () => {
      const result = controller.health();

      expect(typeof result.uptime).toBe('number');
      expect(result.uptime).toBeGreaterThanOrEqual(0);
    });

    it('should return version from environment or default', () => {
      const result = controller.health();

      expect(typeof result.version).toBe('string');
      expect(result.version.length).toBeGreaterThan(0);
    });

    it('should return default version 0.1.0 when npm_package_version is not set', () => {
      const originalVersion = process.env.npm_package_version;
      delete process.env.npm_package_version;

      const result = controller.health();

      expect(result.version).toBe('0.1.0');

      // Restore original value
      if (originalVersion) {
        process.env.npm_package_version = originalVersion;
      }
    });

    it('should use version from config service', () => {
      // The version is read from ConfigService which is already mocked to return '0.1.0'
      const result = controller.health();

      expect(result.version).toBe('0.1.0');
    });

    it('should fallback to 0.1.0 when config service returns undefined', async () => {
      // Create a new controller instance with undefined version
      const mockConfigUndefined = {
        get: jest.fn((key: string) => {
          if (key === 'app.version') return undefined;
          if (key === 'app.nodeEnv') return 'test';
          return undefined;
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          {
            provide: DataSource,
            useValue: {
              query: jest.fn(),
            },
          },
          {
            provide: ConfigService,
            useValue: mockConfigUndefined,
          },
          {
            provide: CACHE_MANAGER,
            useValue: {
              set: jest.fn(),
              get: jest.fn(),
            },
          },
          {
            provide: getQueueToken('email'),
            useValue: {
              getJobCounts: jest.fn(),
            },
          },
        ],
      }).compile();

      const controllerWithUndefined = module.get<HealthController>(HealthController);
      const result = controllerWithUndefined.health();

      expect(result.version).toBe('0.1.0');
    });

    it('should increment uptime over time', async () => {
      const result1 = controller.health();

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 100));

      const result2 = controller.health();

      expect(result2.uptime).toBeGreaterThanOrEqual(result1.uptime);
    });
  });

  describe('ready', () => {
    it('should return healthy status when all checks pass', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'healthy',
          checks: {
            database: 'up',
            redis: 'up',
            queue: 'up',
          },
        }),
      );
    });

    it('should return default version 0.1.0 in ready check when npm_package_version is not set', async () => {
      const originalVersion = process.env.npm_package_version;
      delete process.env.npm_package_version;

      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          version: '0.1.0',
        }),
      );

      // Restore original value
      if (originalVersion) {
        process.env.npm_package_version = originalVersion;
      }
    });

    it('should return unhealthy status when database check fails', async () => {
      jest.spyOn(dataSource, 'query').mockRejectedValue(new Error('DB connection failed'));
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'unhealthy',
          checks: {
            database: 'down',
            redis: 'up',
            queue: 'up',
          },
        }),
      );
    });

    it('should return unhealthy status when redis check fails', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockRejectedValue(new Error('Redis connection failed'));
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'unhealthy',
          checks: {
            database: 'up',
            redis: 'down',
            queue: 'up',
          },
        }),
      );
    });

    it('should return unhealthy when both checks fail', async () => {
      jest.spyOn(dataSource, 'query').mockRejectedValue(new Error('DB failed'));
      jest.spyOn(cacheManager, 'set').mockRejectedValue(new Error('Redis failed'));
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'unhealthy',
          checks: {
            database: 'down',
            redis: 'down',
            queue: 'up',
          },
        }),
      );
    });

    it('should execute database query check', async () => {
      const querySpy = jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(querySpy).toHaveBeenCalledWith('SELECT 1');
    });

    it('should test redis with set and get operations', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      const setSpy = jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      const getSpy = jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(setSpy).toHaveBeenCalledWith('health:ping', 'pong', 5000);
      expect(getSpy).toHaveBeenCalledWith('health:ping');
    });

    it('should mark redis as down if get returns wrong value', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('wrong-value');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          checks: {
            database: 'up',
            redis: 'down',
            queue: 'up',
          },
        }),
      );
    });

    it('should include timestamp, version, and uptime', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest.spyOn(emailQueue, 'getJobCounts').mockResolvedValue({});

      await controller.ready(mockReply);

      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          timestamp: expect.any(String),
          version: expect.any(String),
          uptime: expect.any(Number),
        }),
      );
    });

    it('should return unhealthy status when queue check fails', async () => {
      jest.spyOn(dataSource, 'query').mockResolvedValue([]);
      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue('pong');
      jest
        .spyOn(emailQueue, 'getJobCounts')
        .mockRejectedValue(new Error('Queue connection failed'));

      await controller.ready(mockReply);

      expect(mockReply.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'unhealthy',
          checks: {
            database: 'up',
            redis: 'up',
            queue: 'down',
          },
        }),
      );
    });
  });

  describe('details', () => {
    it('should return detailed health information', () => {
      const result = controller.details();

      expect(result).toHaveProperty('status', 'healthy');
      expect(result).toHaveProperty('timestamp');
      expect(result).toHaveProperty('version');
      expect(result).toHaveProperty('uptime');
      expect(result).toHaveProperty('environment');
      expect(result).toHaveProperty('memory');
      expect(result).toHaveProperty('cpu');
    });

    it('should return default version 0.1.0 in details when npm_package_version is not set', () => {
      const originalVersion = process.env.npm_package_version;
      delete process.env.npm_package_version;

      const result = controller.details();

      expect(result.version).toBe('0.1.0');

      // Restore original value
      if (originalVersion) {
        process.env.npm_package_version = originalVersion;
      }
    });

    it('should include memory usage information', () => {
      const result = controller.details();

      expect(result.memory).toHaveProperty('used');
      expect(result.memory).toHaveProperty('total');
      expect(result.memory).toHaveProperty('unit', 'MB');
      expect(typeof result.memory.used).toBe('number');
      expect(typeof result.memory.total).toBe('number');
      expect(result.memory.used).toBeGreaterThan(0);
      expect(result.memory.total).toBeGreaterThan(0);
    });

    it('should include CPU usage information', () => {
      const result = controller.details();

      expect(result.cpu).toHaveProperty('user');
      expect(result.cpu).toHaveProperty('system');
      expect(typeof result.cpu.user).toBe('number');
      expect(typeof result.cpu.system).toBe('number');
    });

    it('should include environment information', () => {
      const result = controller.details();

      expect(result.environment).toBeDefined();
      expect(typeof result.environment).toBe('string');
    });

    it('should return consistent structure on multiple calls', () => {
      const result1 = controller.details();
      const result2 = controller.details();

      expect(Object.keys(result1).sort()).toEqual(Object.keys(result2).sort());
    });

    it('should show memory in MB', () => {
      const result = controller.details();

      expect(result.memory.unit).toBe('MB');
      // Memory values should be reasonable (not in bytes)
      expect(result.memory.used).toBeLessThan(10000); // Less than 10GB
      expect(result.memory.total).toBeLessThan(10000);
    });

    it('should include version matching health endpoint', () => {
      const healthResult = controller.health();
      const detailsResult = controller.details();

      expect(detailsResult.version).toBe(healthResult.version);
    });

    it('should include uptime matching health endpoint', () => {
      const healthResult = controller.health();
      const detailsResult = controller.details();

      // Allow 1 second difference due to execution time
      expect(Math.abs(detailsResult.uptime - healthResult.uptime)).toBeLessThan(1);
    });
  });
});
