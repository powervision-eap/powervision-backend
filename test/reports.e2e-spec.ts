import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp, registerAndLogin } from './utils/test-helpers';
import request from 'supertest';

describe('Reports E2E', () => {
  let app: NestFastifyApplication;
  let server: any;
  let accessToken: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();

    const auth = await registerAndLogin(server, { email: `reports-e2e-${Date.now()}@test.com` });
    accessToken = auth.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  // --- Auth barriers (401) ---

  describe('401 Unauthorized (no token)', () => {
    it('GET /reports/dashboard', async () => {
      const res = await request(server).get('/reports/dashboard').expect(401);
      expect(res.body).toHaveProperty('statusCode', 401);
      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('error');
    });

    it('GET /reports/utilization', async () => {
      const res = await request(server).get('/reports/utilization').expect(401);
      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('GET /reports/accounts/listing', async () => {
      const res = await request(server).get('/reports/accounts/listing').expect(401);
      expect(res.body).toHaveProperty('statusCode', 401);
    });
  });

  // --- Role barriers (403) — hr_poc cannot access admin/manager endpoints ---

  describe('403 Forbidden (hr_poc role)', () => {
    it('GET /reports/dashboard', async () => {
      const res = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
      expect(res.body).toHaveProperty('message', 'Forbidden resource');
      expect(res.body).toHaveProperty('error');
    });

    it('GET /reports/utilization', async () => {
      const res = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /reports/utilization/detailed', async () => {
      const res = await request(server)
        .get('/reports/utilization/detailed')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /reports/accounts/listing', async () => {
      const res = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /reports/engagement', async () => {
      const res = await request(server)
        .get('/reports/engagement')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('POST /reports/export', async () => {
      const res = await request(server)
        .post('/reports/export')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ type: 'utilization' })
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /reports/account/:accountId', async () => {
      const res = await request(server)
        .get('/reports/account/a1111111-1111-4111-a111-111111111111')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });
  });

  // --- HR Dashboard — hr_poc CAN access this endpoint ---

  describe('GET /reports/hr-dashboard/:accountId (hr_poc allowed)', () => {
    it('should not return 401 or 403 for hr_poc user', async () => {
      const res = await request(server)
        .get('/reports/hr-dashboard/a1111111-1111-4111-a111-111111111111')
        .set('Authorization', `Bearer ${accessToken}`);

      // hr_poc is allowed — expect 200 (success) or 404 (account not found), never 401/403
      expect([200, 404]).toContain(res.status);
    });

    it('should return 401 without authentication', async () => {
      const res = await request(server)
        .get('/reports/hr-dashboard/a1111111-1111-4111-a111-111111111111')
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });
  });
});
