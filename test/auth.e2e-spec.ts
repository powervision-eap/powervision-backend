import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp } from './utils/test-helpers';
import request from 'supertest';

describe('Auth E2E', () => {
  let app: NestFastifyApplication;
  let server: any;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('should register a new user and return tokens', async () => {
      const email = `auth-reg-${Date.now()}-1@test.com`;
      const response = await request(server)
        .post('/auth/register')
        .send({
          email,
          password: 'Test1234!',
          firstName: 'John',
          lastName: 'Doe',
        })
        .expect(201);

      expect(response.body.data).toHaveProperty('accessToken');
      expect(response.body.data).toHaveProperty('refreshToken');
      expect(response.body.data.user).toHaveProperty('id');
      expect(response.body.data.user).toHaveProperty('email', email);
    });

    it('should reject registration with invalid email', async () => {
      const response = await request(server)
        .post('/auth/register')
        .send({
          email: 'invalid-email',
          password: 'Test1234!',
          firstName: 'John',
          lastName: 'Doe',
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
      expect(response.body).toHaveProperty('message');
    });

    it('should reject registration with weak password', async () => {
      const response = await request(server)
        .post('/auth/register')
        .send({
          email: `auth-reg-${Date.now()}-weak@test.com`,
          password: 'weak',
          firstName: 'John',
          lastName: 'Doe',
        })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
    });

    it('should reject duplicate email with 409', async () => {
      const email = `auth-reg-${Date.now()}-dup@test.com`;
      const dto = {
        email,
        password: 'Test1234!',
        firstName: 'John',
        lastName: 'Doe',
      };

      await request(server).post('/auth/register').send(dto).expect(201);

      const response = await request(server).post('/auth/register').send(dto).expect(409);

      expect(response.body.statusCode).toBe(409);
      expect(response.body.message).toBe('Email already exists');
    });
  });

  describe('POST /auth/login', () => {
    const loginEmail = `auth-login-${Date.now()}@test.com`;
    const loginPassword = 'Test1234!';

    beforeAll(async () => {
      const registerRes = await request(server).post('/auth/register').send({
        email: loginEmail,
        password: loginPassword,
        firstName: 'Login',
        lastName: 'Test',
      });

      if (registerRes.status !== 201) {
        console.error(
          `[login beforeAll] register failed: status=${registerRes.status} body=${JSON.stringify(registerRes.body)}`,
        );
      }
      expect(registerRes.status).toBe(201);

      // Complete first-login flow (clears isFirstLogin flag so login returns tokens)
      const changePwRes = await request(server)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`)
        .send({ currentPassword: loginPassword, newPassword: loginPassword });

      if (changePwRes.status !== 201) {
        console.error(
          `[login beforeAll] change-password failed: status=${changePwRes.status} body=${JSON.stringify(changePwRes.body)}`,
        );
      }
      expect(changePwRes.status).toBe(201);
    });

    it('should login successfully with valid credentials', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({ email: loginEmail, password: loginPassword })
        .expect(201);

      expect(response.body.data).toHaveProperty('accessToken');
      expect(response.body.data).toHaveProperty('refreshToken');
      expect(response.body.data.user).toHaveProperty('email', loginEmail);
    });

    it('should return JWT-formatted tokens', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({ email: loginEmail, password: loginPassword })
        .expect(201);

      const { accessToken, refreshToken } = response.body.data;
      expect(accessToken.split('.').length).toBe(3);
      expect(refreshToken.split('.').length).toBe(3);
    });

    it('should reject login with wrong password', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({ email: loginEmail, password: 'WrongPassword123!' })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('should reject login with nonexistent email', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({ email: 'nonexistent@test.com', password: loginPassword })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('should lock account after 5 failed attempts', async () => {
      const lockEmail = `auth-lock-${Date.now()}@test.com`;
      await request(server)
        .post('/auth/register')
        .send({
          email: lockEmail,
          password: loginPassword,
          firstName: 'Lock',
          lastName: 'Test',
        })
        .expect(201);

      for (let i = 0; i < 5; i++) {
        await request(server)
          .post('/auth/login')
          .send({ email: lockEmail, password: 'WrongPassword123!' })
          .expect(401);
      }

      const response = await request(server)
        .post('/auth/login')
        .send({ email: lockEmail, password: loginPassword })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
      expect(response.body.message).toContain('locked');
    });
  });

  describe('POST /auth/refresh', () => {
    let refreshToken: string;

    beforeAll(async () => {
      const email = `auth-refresh-${Date.now()}@test.com`;
      const registerRes = await request(server)
        .post('/auth/register')
        .send({
          email,
          password: 'Test1234!',
          firstName: 'Refresh',
          lastName: 'Test',
        })
        .expect(201);

      await request(server)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`)
        .send({ currentPassword: 'Test1234!', newPassword: 'Test1234!' })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({ email, password: 'Test1234!' })
        .expect(201);

      refreshToken = loginResponse.body.data.refreshToken;
    });

    it('should refresh tokens with valid refresh token', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .send({ refreshToken })
        .expect(201);

      expect(response.body.data).toHaveProperty('accessToken');
      expect(response.body.data).toHaveProperty('refreshToken');
    });

    it('should reject refresh with invalid token', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .send({ refreshToken: 'invalid-token' })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('should reject refresh with missing token', async () => {
      const response = await request(server).post('/auth/refresh').send({}).expect(400);

      expect(response.body.statusCode).toBe(400);
    });
  });

  describe('POST /auth/forgot-password', () => {
    const forgotEmail = `auth-forgot-${Date.now()}@test.com`;

    beforeAll(async () => {
      await request(server)
        .post('/auth/register')
        .send({
          email: forgotEmail,
          password: 'Test1234!',
          firstName: 'Forgot',
          lastName: 'Password',
        })
        .expect(201);
    });

    it('should return success for valid email', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({ email: forgotEmail })
        .expect(201);

      expect(response.body.data).toHaveProperty('message');
    });

    it('should return success for nonexistent email (no user enumeration)', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({ email: 'nonexistent@test.com' })
        .expect(201);

      expect(response.body.data).toHaveProperty('message');
    });

    it('should reject invalid email format', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({ email: 'invalid-email' })
        .expect(400);

      expect(response.body.statusCode).toBe(400);
    });

    it('should reject missing email', async () => {
      const response = await request(server).post('/auth/forgot-password').send({}).expect(400);

      expect(response.body.statusCode).toBe(400);
    });
  });

  describe('GET /auth/profile', () => {
    let accessToken: string;

    beforeAll(async () => {
      const email = `auth-profile-${Date.now()}@test.com`;
      const registerRes = await request(server)
        .post('/auth/register')
        .send({
          email,
          password: 'Test1234!',
          firstName: 'Profile',
          lastName: 'Test',
        })
        .expect(201);

      await request(server)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`)
        .send({ currentPassword: 'Test1234!', newPassword: 'Test1234!' })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({ email, password: 'Test1234!' })
        .expect(201);

      accessToken = loginResponse.body.data.accessToken;
    });

    it('should return authenticated user profile', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data).toHaveProperty('email');
      expect(response.body.data).toHaveProperty('firstName', 'Profile');
      expect(response.body.data).toHaveProperty('lastName', 'Test');
      expect(response.body.data).toHaveProperty('role');
      expect(response.body.data).toHaveProperty('isActive');
      expect(response.body.data).toHaveProperty('mfaEnabled');
    });

    it('should reject request without token', async () => {
      const response = await request(server).get('/auth/profile').expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('should reject request with invalid token', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });
  });

  describe('Auth Integration', () => {
    it('should invalidate old refresh token after refresh', async () => {
      const email = `auth-integ-${Date.now()}-1@test.com`;
      const registerRes = await request(server)
        .post('/auth/register')
        .send({
          email,
          password: 'Test1234!',
          firstName: 'Integration',
          lastName: 'Test',
        })
        .expect(201);

      await request(server)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`)
        .send({ currentPassword: 'Test1234!', newPassword: 'Test1234!' })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({ email, password: 'Test1234!' })
        .expect(201);

      const oldRefreshToken = loginResponse.body.data.refreshToken;

      // Wait so the new refresh token gets a different iat (issued-at) timestamp
      await new Promise((r) => setTimeout(r, 1100));

      await request(server)
        .post('/auth/refresh')
        .send({ refreshToken: oldRefreshToken })
        .expect(201);

      const response = await request(server)
        .post('/auth/refresh')
        .send({ refreshToken: oldRefreshToken })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('should revoke refresh token after logout', async () => {
      const email = `auth-integ-${Date.now()}-2@test.com`;
      const registerRes = await request(server)
        .post('/auth/register')
        .send({
          email,
          password: 'Test1234!',
          firstName: 'Logout',
          lastName: 'Test',
        })
        .expect(201);

      await request(server)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${registerRes.body.data.accessToken}`)
        .send({ currentPassword: 'Test1234!', newPassword: 'Test1234!' })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({ email, password: 'Test1234!' })
        .expect(201);

      const { accessToken, refreshToken } = loginResponse.body.data;

      await request(server)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(201);

      // Refresh token should be blacklisted and nulled after logout
      const response = await request(server)
        .post('/auth/refresh')
        .send({ refreshToken })
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });
  });
});
