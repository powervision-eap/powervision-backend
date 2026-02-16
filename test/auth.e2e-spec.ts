import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp } from './utils/test-helpers';
import * as request from 'supertest';
import { resetFixtures } from './utils/fixtures';

describe('Auth E2E (POST /auth/register, /auth/login, /auth/refresh, /auth/forgot-password, GET /auth/profile)', () => {
  let app: NestFastifyApplication;
  let server: any;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    resetFixtures();
  });

  describe('POST /auth/register', () => {
    it('should register a new user successfully', async () => {
      const registerDto = {
        email: 'newuser@test.com',
        password: 'Test1234!',
        firstName: 'John',
        lastName: 'Doe',
      };

      const response = await request(server)
        .post('/auth/register')
        .send(registerDto)
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email', 'newuser@test.com');
      expect(response.body).toHaveProperty('firstName', 'John');
      expect(response.body).toHaveProperty('lastName', 'Doe');
    });

    it('should reject registration with invalid email', async () => {
      const registerDto = {
        email: 'invalid-email',
        password: 'Test1234!',
        firstName: 'John',
        lastName: 'Doe',
      };

      const response = await request(server)
        .post('/auth/register')
        .send(registerDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('statusCode', 400);
    });

    it('should reject registration with weak password', async () => {
      const registerDto = {
        email: 'test@test.com',
        password: 'weak',
        firstName: 'John',
        lastName: 'Doe',
      };

      const response = await request(server)
        .post('/auth/register')
        .send(registerDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject duplicate email registration', async () => {
      const registerDto = {
        email: 'duplicate@test.com',
        password: 'Test1234!',
        firstName: 'John',
        lastName: 'Doe',
      };

      // First registration
      await request(server)
        .post('/auth/register')
        .send(registerDto)
        .expect(201);

      // Duplicate registration
      const response = await request(server)
        .post('/auth/register')
        .send(registerDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/login', () => {
    let testEmail: string;
    let testPassword: string;

    beforeEach(async () => {
      testEmail = 'login-test@test.com';
      testPassword = 'Test1234!';

      // Register a user first
      await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Login',
          lastName: 'Test',
        })
        .expect(201);
    });

    it('should login successfully with valid credentials', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user).toHaveProperty('email', testEmail);
    });

    it('should reject login with invalid email', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({
          email: 'nonexistent@test.com',
          password: testPassword,
        })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject login with incorrect password', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: 'WrongPassword123!',
        })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return tokens in correct format', async () => {
      const response = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      const { accessToken, refreshToken } = response.body;
      expect(typeof accessToken).toBe('string');
      expect(typeof refreshToken).toBe('string');
      expect(accessToken.split('.').length).toBe(3); // JWT format
      expect(refreshToken.split('.').length).toBe(3);
    });

    it('should lock account after 5 failed login attempts', async () => {
      // Try 5 failed logins
      for (let i = 0; i < 5; i++) {
        await request(server)
          .post('/auth/login')
          .send({
            email: testEmail,
            password: 'WrongPassword123!',
          })
          .expect(401);
      }

      // Next attempt should be locked
      const response = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(423); // Locked

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/refresh', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const testEmail = 'refresh-test@test.com';
      const testPassword = 'Test1234!';

      // Register and login
      await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Refresh',
          lastName: 'Test',
        })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      refreshToken = loginResponse.body.refreshToken;
    });

    it('should refresh access token with valid refresh token', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .send({
          refreshToken,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(typeof response.body.accessToken).toBe('string');
    });

    it('should reject refresh with invalid refresh token', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .send({
          refreshToken: 'invalid-token',
        })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject refresh with missing refresh token', async () => {
      const response = await request(server)
        .post('/auth/refresh')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/forgot-password', () => {
    let testEmail: string;

    beforeEach(async () => {
      testEmail = 'forgot-password@test.com';

      // Register a user
      await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: 'Test1234!',
          firstName: 'Forgot',
          lastName: 'Password',
        })
        .expect(201);
    });

    it('should send password reset email for valid email', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({
          email: testEmail,
        })
        .expect(200);

      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toContain('email');
    });

    it('should handle nonexistent email gracefully (security: no user enumeration)', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({
          email: 'nonexistent@test.com',
        })
        .expect(200); // Should return 200 even if user doesn't exist

      expect(response.body).toHaveProperty('message');
    });

    it('should reject invalid email format', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({
          email: 'invalid-email',
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject forgot password without email', async () => {
      const response = await request(server)
        .post('/auth/forgot-password')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /auth/profile', () => {
    let accessToken: string;
    let userId: string;

    beforeEach(async () => {
      const testEmail = 'profile-test@test.com';
      const testPassword = 'Test1234!';

      // Register user
      const registerResponse = await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Profile',
          lastName: 'Test',
        })
        .expect(201);

      userId = registerResponse.body.id;

      // Login to get access token
      const loginResponse = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      accessToken = loginResponse.body.accessToken;
    });

    it('should return authenticated user profile', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', userId);
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('firstName', 'Profile');
      expect(response.body).toHaveProperty('lastName', 'Test');
    });

    it('should reject profile request without token', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile request with invalid token', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile request with malformed authorization header', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', 'InvalidFormat token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return profile with all expected fields', async () => {
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('firstName');
      expect(response.body).toHaveProperty('lastName');
      expect(response.body).toHaveProperty('role');
      expect(response.body).toHaveProperty('isActive');
      expect(response.body).toHaveProperty('mfaEnabled');
    });
  });

  describe('Auth Integration Tests', () => {
    it('should not allow using old refresh token after refresh', async () => {
      const testEmail = 'integration-test@test.com';
      const testPassword = 'Test1234!';

      // Register and login
      await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Integration',
          lastName: 'Test',
        })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      const oldRefreshToken = loginResponse.body.refreshToken;

      // Refresh once (should succeed)
      await request(server)
        .post('/auth/refresh')
        .send({
          refreshToken: oldRefreshToken,
        })
        .expect(200);

      // Try to use old refresh token again (should fail)
      const response = await request(server)
        .post('/auth/refresh')
        .send({
          refreshToken: oldRefreshToken,
        })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should allow logout and revoke tokens', async () => {
      const testEmail = 'logout-test@test.com';
      const testPassword = 'Test1234!';

      // Register and login
      await request(server)
        .post('/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Logout',
          lastName: 'Test',
        })
        .expect(201);

      const loginResponse = await request(server)
        .post('/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(200);

      const accessToken = loginResponse.body.accessToken;

      // Logout
      await request(server)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      // Try to use access token after logout (should fail)
      const response = await request(server)
        .get('/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });
});
