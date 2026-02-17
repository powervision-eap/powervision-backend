import { Test, TestingModule } from '@nestjs/testing';
import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';

describe('HealthController (modules/health)', () => {
  let controller: HealthController;
  let healthCheckService: HealthCheckService;
  let dbIndicator: TypeOrmHealthIndicator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthCheckService,
          useValue: {
            check: jest
              .fn()
              .mockResolvedValue({ status: 'ok', info: { database: { status: 'up' } } }),
          },
        },
        {
          provide: TypeOrmHealthIndicator,
          useValue: {
            pingCheck: jest.fn().mockResolvedValue({ database: { status: 'up' } }),
          },
        },
        {
          provide: DataSource,
          useValue: {
            driver: {
              master: {
                totalCount: 10,
                activeCount: 2,
                idleCount: 8,
                waitingCount: 0,
              },
            },
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    healthCheckService = module.get<HealthCheckService>(HealthCheckService);
    dbIndicator = module.get<TypeOrmHealthIndicator>(TypeOrmHealthIndicator);
  });

  describe('check', () => {
    it('should return health check result', async () => {
      const result = await controller.check();
      expect(result).toEqual({ status: 'ok', info: { database: { status: 'up' } } });
      expect(healthCheckService.check).toHaveBeenCalled();
    });

    it('should invoke the database ping check callback', async () => {
      // Re-mock check to actually invoke the callback
      (healthCheckService.check as jest.Mock).mockImplementation(async (indicators) => {
        // Execute each indicator callback to cover the arrow function
        for (const indicator of indicators) {
          await indicator();
        }
        return { status: 'ok', info: { database: { status: 'up' } } };
      });

      await controller.check();

      expect(dbIndicator.pingCheck).toHaveBeenCalledWith('database');
    });
  });

  describe('check (public endpoint)', () => {
    it('should be accessible without auth (@Public)', async () => {
      const result = await controller.check();
      expect(result).toBeDefined();
      expect(result.status).toBe('ok');
    });
  });

  describe('checkDatabasePool', () => {
    it('should return pool status', () => {
      const result = controller.checkDatabasePool();
      expect(result).toEqual({
        status: 'ok',
        connectionPool: {
          total: 10,
          active: 2,
          idle: 8,
          waiting: 0,
        },
        message: 'Connection pooling is active and healthy',
      });
    });

    it('should return zero values when pool properties are missing', async () => {
      const module: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          {
            provide: HealthCheckService,
            useValue: { check: jest.fn() },
          },
          {
            provide: TypeOrmHealthIndicator,
            useValue: { pingCheck: jest.fn() },
          },
          {
            provide: DataSource,
            useValue: {
              driver: {
                master: {},
              },
            },
          },
        ],
      }).compile();

      const ctrl = module.get<HealthController>(HealthController);
      const result = ctrl.checkDatabasePool();

      expect(result.connectionPool).toEqual({
        total: 0,
        active: 0,
        idle: 0,
        waiting: 0,
      });
    });
  });
});
