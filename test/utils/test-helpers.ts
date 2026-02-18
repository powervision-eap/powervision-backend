import { Test, TestingModule } from '@nestjs/testing';
import { Type, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ThrottleBehindLoginGuard } from '@/common/guards/throttle-behind-login.guard';
import request from 'supertest';

/**
 * Create a NestJS test module with the given module class.
 * Used for integration/e2e tests.
 * Disables rate limiting so tests aren't blocked by 429 responses.
 */
export async function createTestApp(moduleClass: Type): Promise<NestFastifyApplication> {
  const moduleRef: TestingModule = await Test.createTestingModule({
    imports: [moduleClass],
  })
    .overrideGuard(ThrottleBehindLoginGuard)
    .useValue({ canActivate: () => true })
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return app;
}

/**
 * Create a mock repository with standard TypeORM methods.
 */
export function createMockRepository() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    create: jest.fn().mockImplementation((dto) => dto),
    save: jest.fn().mockImplementation((entity) => Promise.resolve({ id: 'mock-uuid', ...entity })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    delete: jest.fn().mockResolvedValue({ affected: 1 }),
    softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(() => ({
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      andWhereInIds: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
      getCount: jest.fn().mockResolvedValue(0),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getRawMany: jest.fn().mockResolvedValue([]),
      getRawOne: jest.fn().mockResolvedValue(null),
    })),
  };
}

/**
 * Create a mock audit service.
 */
export function createMockAuditService() {
  return {
    log: jest.fn().mockResolvedValue({ id: 'audit-uuid' }),
    findAll: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20 } }),
  };
}

/**
 * Create a mock BullMQ queue.
 */
export function createMockQueue() {
  return {
    add: jest.fn().mockResolvedValue({ id: 'job-uuid' }),
    addBulk: jest.fn().mockResolvedValue([]),
    getRepeatableJobs: jest.fn().mockResolvedValue([]),
    removeRepeatableByKey: jest.fn().mockResolvedValue(undefined),
  };
}

/**
 * Create a mock JWT service.
 */
export function createMockJwtService() {
  return {
    sign: jest.fn().mockReturnValue('mock-jwt-token'),
    signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    verify: jest.fn().mockReturnValue({ sub: 'user-uuid', email: 'test@test.com', role: 'admin' }),
    verifyAsync: jest
      .fn()
      .mockResolvedValue({ sub: 'user-uuid', email: 'test@test.com', role: 'admin' }),
  };
}

/**
 * Register a user and return tokens.
 * Used by E2E tests that need authenticated requests.
 *
 * Note: The TransformInterceptor wraps success responses in { data }.
 * Register returns { data: { accessToken, refreshToken, user: { id, ... } } }.
 * Login returns { data: { accessToken, refreshToken, user: { id, ... } } }.
 * The registered user gets role 'hr_poc'.
 */
export async function registerAndLogin(
  server: any,
  overrides: { email?: string; password?: string; firstName?: string; lastName?: string } = {},
): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
  const email = overrides.email || `e2e-${Date.now()}@test.com`;
  const password = overrides.password || 'Test1234!';

  const registerResponse = await request(server)
    .post('/auth/register')
    .send({
      email,
      password,
      firstName: overrides.firstName || 'E2E',
      lastName: overrides.lastName || 'Test',
    });

  // Register returns tokens directly (via issueTokens), wrapped in { data }
  if (registerResponse.status === 201) {
    const data = registerResponse.body.data;
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      userId: data.user?.id,
    };
  }

  // If registration fails (e.g. duplicate), try login
  const loginResponse = await request(server).post('/auth/login').send({ email, password });
  const data = loginResponse.body.data;
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    userId: data.user?.id,
  };
}

/**
 * Mock user payload for authenticated requests.
 */
export function mockUser(
  overrides: Partial<{
    sub: string;
    email: string;
    role: string;
    roleId: string | null;
  }> = {},
) {
  return {
    sub: overrides.sub || 'user-uuid',
    email: overrides.email || 'test@example.com',
    role: overrides.role || 'admin',
    roleId: overrides.roleId ?? 'role-uuid',
  };
}
