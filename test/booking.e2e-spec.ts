import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp, registerAndLogin } from './utils/test-helpers';
import request from 'supertest';

describe('Booking E2E', () => {
  let app: NestFastifyApplication;
  let server: any;
  let accessToken: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();

    const auth = await registerAndLogin(server, { email: 'booking-e2e@test.com' });
    accessToken = auth.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  // ── Auth barriers ─────────────────────────────────────────

  describe('Authentication', () => {
    it('GET /mobile/booking/available-slots returns 401 without token', async () => {
      const res = await request(server)
        .get('/mobile/booking/available-slots')
        .query({ providerId: '00000000-0000-0000-0000-000000000001', date: '2026-06-15' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('POST /mobile/booking returns 401 without token', async () => {
      const res = await request(server)
        .post('/mobile/booking')
        .send({
          caseId: '00000000-0000-0000-0000-000000000001',
          providerId: '00000000-0000-0000-0000-000000000002',
          scheduledAt: '2026-06-15T10:00:00Z',
        })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('PATCH /mobile/booking/:id/reschedule returns 401 without token', async () => {
      const res = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000001/reschedule')
        .send({ newScheduledAt: '2026-06-20T10:00:00Z' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('PATCH /mobile/booking/:id/cancel returns 401 without token', async () => {
      const res = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000001/cancel')
        .send({ reason: 'Testing' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('returns 401 with invalid Bearer token', async () => {
      const res = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', 'Bearer invalid-token')
        .query({ providerId: '00000000-0000-0000-0000-000000000001', date: '2026-06-15' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });
  });

  // ── Available Slots ───────────────────────────────────────

  describe('GET /mobile/booking/available-slots', () => {
    it('returns 404 for non-existent provider', async () => {
      const res = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({ providerId: '00000000-0000-0000-0000-000000000999', date: '2026-06-15' })
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message', 'Provider not found');
    });
  });

  // ── Create Booking ────────────────────────────────────────

  describe('POST /mobile/booking', () => {
    it('returns 400 when caseId is missing (DTO validation)', async () => {
      const res = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          providerId: '00000000-0000-0000-0000-000000000001',
          scheduledAt: '2026-06-15T10:00:00Z',
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('returns 400 when caseId is not a valid UUID', async () => {
      const res = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          caseId: 'not-a-uuid',
          providerId: '00000000-0000-0000-0000-000000000001',
          scheduledAt: '2026-06-15T10:00:00Z',
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('returns 404 when case not found for authenticated user', async () => {
      const res = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          caseId: '00000000-0000-0000-0000-000000000001',
          providerId: '00000000-0000-0000-0000-000000000002',
          scheduledAt: '2026-06-15T10:00:00Z',
        })
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message', 'Case not found');
    });
  });

  // ── Reschedule ────────────────────────────────────────────

  describe('PATCH /mobile/booking/:id/reschedule', () => {
    it('returns 400 for invalid UUID param', async () => {
      const res = await request(server)
        .patch('/mobile/booking/not-a-uuid/reschedule')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ newScheduledAt: '2026-06-20T10:00:00Z' })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('returns 404 for non-existent session', async () => {
      const res = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000999/reschedule')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ newScheduledAt: '2026-06-20T10:00:00Z' })
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message', 'Session not found');
    });
  });

  // ── Cancel ────────────────────────────────────────────────

  describe('PATCH /mobile/booking/:id/cancel', () => {
    it('returns 400 for invalid UUID param', async () => {
      const res = await request(server)
        .patch('/mobile/booking/not-a-uuid/cancel')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ reason: 'Testing' })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('returns 400 when reason is missing (DTO validation)', async () => {
      const res = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000001/cancel')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({})
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('returns 404 for non-existent session', async () => {
      const res = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000999/cancel')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ reason: 'No longer needed' })
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message', 'Session not found');
    });
  });
});
