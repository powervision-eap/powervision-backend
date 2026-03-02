/**
 * Integration tests: PermissionGuard on session routes.
 *
 * Verifies that the `scheduler_portal` module key (not the legacy
 * `session_management`) is correctly evaluated by PermissionGuard for
 * read vs. write access levels.
 *
 * These tests exercise the guard + service layer together without
 * spinning up a real DB — the RolesService.can() call is mocked.
 *
 * A Fastify preHandler hook reads the `x-test-user` request header and sets
 * `request.user` so PermissionGuard has a user object to inspect —
 * mirroring what JwtAuthGuard does in production without requiring a real JWT
 * or a live database connection.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { SessionsController } from '@/modules/sessions/sessions.controller';
import { SessionsService } from '@/modules/sessions/sessions.service';
import { PermissionGuard } from '@/common/guards/permission.guard';
import { RolesService } from '@/modules/roles/roles.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Create a minimal JWT-like user object that PermissionGuard reads from req.user */
function makeReqUser(opts: {
  roleId: string;
  adminAccess?: boolean;
  role?: string;
}): Record<string, unknown> {
  return {
    sub: 'user-001',
    id: 'user-001',
    email: 'test@example.com',
    role: opts.role ?? 'EAPCounseling_Counselor',
    roleId: opts.roleId,
    adminAccess: opts.adminAccess ?? false,
  };
}

// ── Test suite ────────────────────────────────────────────────────────────────

describe('SessionsController — PermissionGuard (scheduler_portal key)', () => {
  let app: NestFastifyApplication;
  let mockRolesService: { can: jest.Mock };

  beforeAll(async () => {
    mockRolesService = {
      can: jest.fn(),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [SessionsController],
      providers: [
        {
          provide: SessionsService,
          useValue: { findAll: jest.fn().mockResolvedValue({ data: [], meta: {} }) },
        },
        { provide: RolesService, useValue: mockRolesService },
        {
          provide: APP_GUARD,
          useFactory: (reflector: Reflector) =>
            new PermissionGuard(reflector, mockRolesService as unknown as RolesService),
          inject: [Reflector],
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    // Register a Fastify preHandler hook to populate request.user from the
    // x-test-user header before NestJS guards run.  This mirrors the
    // production behaviour of JwtAuthGuard (which sets req.user from the
    // validated JWT payload) without requiring a real token or DB.
    //
    // Fastify's preHandler hooks fire before the route handler (and therefore
    // before any NestJS guard that runs inside the route handler wrapper), so
    // PermissionGuard sees req.user correctly via context.switchToHttp().getRequest().
    const fastifyInstance = app.getHttpAdapter().getInstance();
    fastifyInstance.addHook('preHandler', async (req: any, _reply: unknown) => {
      const header = req.headers['x-test-user'] as string | undefined;
      if (header) {
        try {
          req.user = JSON.parse(header);
        } catch {
          // Ignore malformed header — guard will deny access (no user)
        }
      }
    });

    // Wait for Fastify to finish its plugin and route registration.
    // Must be called after addHook so the hook is sealed into the ready state.
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── Correct key: scheduler_portal ─────────────────────────────────────────

  it('GET /sessions — calls can() with scheduler_portal:read and returns 200', async () => {
    const user = makeReqUser({ roleId: 'role-counselor' });

    // Counselor role has scheduler_portal:read
    mockRolesService.can.mockImplementation(
      (roleId: string, module: string, action: string) =>
        roleId === 'role-counselor' && module === 'scheduler_portal' && action === 'read',
    );

    await request(app.getHttpServer())
      .get('/sessions')
      .set('x-test-user', JSON.stringify(user))
      .expect(200);

    // Guard calls can() with scheduler_portal (not legacy session_management)
    expect(mockRolesService.can).toHaveBeenCalledWith('role-counselor', 'scheduler_portal', 'read');
  });

  it('POST /sessions — returns 403 when role only has scheduler_portal:read (not create)', async () => {
    const user = makeReqUser({ roleId: 'role-readonly' });

    // Role only has 'read', not 'create'
    mockRolesService.can.mockImplementation(
      (_roleId: string, _module: string, action: string) => action === 'read',
    );

    // Guards run before ValidationPipe, so the empty body is never validated —
    // PermissionGuard returns false → 403 ForbiddenException before the handler runs.
    await request(app.getHttpServer())
      .post('/sessions')
      .send({})
      .set('x-test-user', JSON.stringify(user))
      .expect(403);

    // Guard was called with create action — returned false → 403
    expect(mockRolesService.can).toHaveBeenCalledWith(
      'role-readonly',
      'scheduler_portal',
      'create',
    );
  });

  it('uses scheduler_portal key (not legacy session_management)', async () => {
    const user = makeReqUser({ roleId: 'role-xyz' });
    mockRolesService.can.mockResolvedValue(true);

    await request(app.getHttpServer()).get('/sessions').set('x-test-user', JSON.stringify(user));

    const callArgs = mockRolesService.can.mock.calls[0] as [string, string, string];
    expect(callArgs[1]).toBe('scheduler_portal');
    expect(callArgs[1]).not.toBe('session_management');
  });
});
