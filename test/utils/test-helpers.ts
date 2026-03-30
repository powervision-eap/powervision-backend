import { Test, TestingModule } from '@nestjs/testing';
import { Type, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DataSource } from 'typeorm';
import { Otp } from '@/database/entities';
import request from 'supertest';

/**
 * Create a NestJS test module with the given module class.
 * Used for integration/e2e tests.
 */
export async function createTestApp(moduleClass: Type): Promise<NestFastifyApplication> {
  const moduleRef: TestingModule = await Test.createTestingModule({
    imports: [moduleClass],
  }).compile();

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
    upsert: jest
      .fn()
      .mockResolvedValue({ identifiers: [{ id: 'mock-uuid' }], generatedMaps: [], raw: [] }),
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
    logWithManager: jest.fn().mockResolvedValue(undefined),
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
 * Complete the 2-step login+MFA flow used in E2E tests.
 *
 * Since 0.3.7 every login returns { requiresMfa: true, tempToken }.
 * This helper:
 *  1. POST /auth/login → gets tempToken
 *  2. Decodes the JWT sub to find the userId
 *  3. Reads the OTP code directly from the test DB (avoids email dependency)
 *  4. POST /auth/verify-mfa → returns { accessToken, refreshToken, user }
 *
 * @param server - Fastify HTTP server from app.getHttpServer()
 * @param app    - NestFastifyApplication instance (needed for DataSource access)
 * @param email  - User's email
 * @param password - User's password
 */
export async function loginWithMfa(
  server: any,
  app: NestFastifyApplication,
  email: string,
  password: string,
): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
  const loginRes = await request(server).post('/auth/login').send({ email, password });

  if (loginRes.status !== 201) {
    throw new Error(`Login failed (${loginRes.status}): ${JSON.stringify(loginRes.body)}`);
  }

  const loginData: {
    accessToken?: string;
    refreshToken?: string;
    requiresMfa?: boolean;
    tempToken?: string;
    user?: { id: string };
  } = loginRes.body.data;

  // Backward-compat: if tokens returned directly (shouldn't happen in prod/test)
  if (loginData?.accessToken) {
    return {
      accessToken: loginData.accessToken,
      refreshToken: loginData.refreshToken!,
      userId: loginData.user?.id ?? '',
    };
  }

  const { tempToken } = loginData;
  if (!tempToken) {
    throw new Error(`Expected tempToken in login response: ${JSON.stringify(loginData)}`);
  }

  // Decode JWT payload (no verify — we just need sub to look up the OTP)
  const jwtPayload = JSON.parse(
    Buffer.from(tempToken.split('.')[1], 'base64url').toString('utf8'),
  ) as { sub: string };
  const userId = jwtPayload.sub;

  // Fetch the OTP that was just generated from the test DB
  const dataSource = app.get(DataSource);
  const otp = await dataSource.getRepository(Otp).findOne({
    where: { userId, type: 'login_mfa', isUsed: false },
    order: { createdAt: 'DESC' },
  });

  if (!otp) {
    throw new Error(`No unused login_mfa OTP found in DB for userId ${userId}`);
  }

  const verifyRes = await request(server)
    .post('/auth/verify-mfa')
    .send({ tempToken, code: otp.code });

  if (verifyRes.status !== 201) {
    throw new Error(`MFA verify failed (${verifyRes.status}): ${JSON.stringify(verifyRes.body)}`);
  }

  return {
    accessToken: verifyRes.body.data.accessToken,
    refreshToken: verifyRes.body.data.refreshToken,
    userId: verifyRes.body.data.user?.id ?? userId,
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
