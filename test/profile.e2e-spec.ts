import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp, registerAndLogin } from './utils/test-helpers';
import request from 'supertest';

describe('Profile E2E (/mobile/profile)', () => {
  let app: NestFastifyApplication;
  let server: any;
  let accessToken: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();

    const auth = await registerAndLogin(server, { email: 'profile-e2e@test.com' });
    accessToken = auth.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Auth barriers', () => {
    it('should return 401 when no auth token is provided', async () => {
      const response = await request(server).get('/mobile/profile').expect(401);

      expect(response.body).toHaveProperty('statusCode', 401);
      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('error');
    });

    it('should return 401 with an invalid token', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('statusCode', 401);
      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('error');
    });

    it('should return 401 without Bearer prefix', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', accessToken)
        .expect(401);

      expect(response.body).toHaveProperty('statusCode', 401);
      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /mobile/profile', () => {
    it('should return 404 for authenticated non-employee user', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message', 'Employee not found');
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('statusCode', 404);
      expect(response.body.error).toHaveProperty('message', 'Employee not found');
      expect(response.body.error).toHaveProperty('error', 'Not Found');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('path');
      expect(response.body).toHaveProperty('requestId');
    });
  });

  describe('PATCH /mobile/profile', () => {
    it('should return 404 for authenticated non-employee user', async () => {
      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ firstName: 'Updated' })
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message', 'Employee not found');
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('error', 'Not Found');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('path');
    });
  });

  describe('GET /mobile/profile/eap-coverage', () => {
    it('should return 404 for authenticated non-employee user', async () => {
      const response = await request(server)
        .get('/mobile/profile/eap-coverage')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message', 'Employee not found');
      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('path');
    });
  });

  describe('GET /mobile/profile/dependents', () => {
    it('should return 404 for authenticated non-employee user', async () => {
      const response = await request(server)
        .get('/mobile/profile/dependents')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message', 'Employee not found');
      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('path');
    });
  });
});
