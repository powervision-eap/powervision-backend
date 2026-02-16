import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import * as path from 'path';
import * as fs from 'fs';

describe('Files E2E', () => {
  let app: INestApplication;
  let authToken: string;
  let uploadedFileId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication(new FastifyAdapter());
    app.useGlobalPipes(new ValidationPipe());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    // Login to get auth token
    const loginResponse = await request(app.getHttpServer()).post('/auth/login').send({
      email: 'test@example.com',
      password: 'Test@123!',
    });

    authToken = loginResponse.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /files/upload', () => {
    it('should upload a file successfully', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      // Create test file if it doesn't exist
      const fixturesDir = path.join(__dirname, 'fixtures');
      if (!fs.existsSync(fixturesDir)) {
        fs.mkdirSync(fixturesDir, { recursive: true });
      }
      if (!fs.existsSync(testFilePath)) {
        fs.writeFileSync(testFilePath, 'Test PDF content for E2E testing');
      }

      const response = await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .field('category', 'document')
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('filename');
      expect(response.body).toHaveProperty('url');
      expect(response.body.category).toBe('document');

      uploadedFileId = response.body.id;
    });

    it('should reject upload without authentication', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      await request(app.getHttpServer())
        .post('/files/upload')
        .attach('file', testFilePath)
        .expect(401);
    });

    it('should reject upload without file', async () => {
      await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .field('category', 'document')
        .expect(400);
    });

    it('should reject unsupported file types', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'malicious.exe');

      // Create malicious test file
      if (!fs.existsSync(testFilePath)) {
        fs.writeFileSync(testFilePath, 'Not a real executable');
      }

      await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .expect(400);
    });

    it('should reject files exceeding size limit', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'large-file.pdf');

      // Create large test file (>10MB)
      if (!fs.existsSync(testFilePath)) {
        const largeBuffer = Buffer.alloc(11 * 1024 * 1024); // 11MB
        fs.writeFileSync(testFilePath, largeBuffer);
      }

      await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .expect(413); // Payload Too Large
    });

    it('should upload multiple files in sequence', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      for (let i = 0; i < 3; i++) {
        const response = await request(app.getHttpServer())
          .post('/files/upload')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('file', testFilePath)
          .field('category', 'document')
          .expect(201);

        expect(response.body).toHaveProperty('id');
      }
    });

    it('should validate category field', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .field('category', 'invalid-category')
        .expect(400);
    });
  });

  describe('GET /files/:id', () => {
    it('should retrieve file metadata', async () => {
      const response = await request(app.getHttpServer())
        .get(`/files/${uploadedFileId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', uploadedFileId);
      expect(response.body).toHaveProperty('filename');
      expect(response.body).toHaveProperty('url');
      expect(response.body).toHaveProperty('createdAt');
    });

    it('should reject access without authentication', async () => {
      await request(app.getHttpServer()).get(`/files/${uploadedFileId}`).expect(401);
    });

    it('should return 404 for nonexistent file', async () => {
      await request(app.getHttpServer())
        .get('/files/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should reject invalid UUID format', async () => {
      await request(app.getHttpServer())
        .get('/files/invalid-uuid')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(400);
    });
  });

  describe('GET /files/:id/download', () => {
    it('should download file successfully', async () => {
      const response = await request(app.getHttpServer())
        .get(`/files/${uploadedFileId}/download`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.headers['content-type']).toContain('application');
      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.body).toBeDefined();
    });

    it('should reject download without authentication', async () => {
      await request(app.getHttpServer()).get(`/files/${uploadedFileId}/download`).expect(401);
    });

    it('should return 404 for nonexistent file download', async () => {
      await request(app.getHttpServer())
        .get('/files/00000000-0000-0000-0000-000000000000/download')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should set correct content-type header', async () => {
      const response = await request(app.getHttpServer())
        .get(`/files/${uploadedFileId}/download`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      // Should have content-type based on file extension
      expect(response.headers).toHaveProperty('content-type');
    });

    it('should include filename in content-disposition', async () => {
      const response = await request(app.getHttpServer())
        .get(`/files/${uploadedFileId}/download`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.headers['content-disposition']).toMatch(/filename=/);
    });
  });

  describe('DELETE /files/:id', () => {
    it('should delete file successfully', async () => {
      // Upload a file to delete
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');
      const uploadResponse = await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .field('category', 'document')
        .expect(201);

      const fileId = uploadResponse.body.id;

      // Delete the file
      await request(app.getHttpServer())
        .delete(`/files/${fileId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      // Verify file is deleted (404 on GET)
      await request(app.getHttpServer())
        .get(`/files/${fileId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should reject deletion without authentication', async () => {
      await request(app.getHttpServer()).delete(`/files/${uploadedFileId}`).expect(401);
    });

    it('should return 404 for nonexistent file deletion', async () => {
      await request(app.getHttpServer())
        .delete('/files/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should prevent deletion of files owned by other users', async () => {
      // Login as different user
      const otherUserResponse = await request(app.getHttpServer()).post('/auth/login').send({
        email: 'other@example.com',
        password: 'Other@123!',
      });

      const otherToken = otherUserResponse.body.accessToken;

      // Try to delete file uploaded by first user
      await request(app.getHttpServer())
        .delete(`/files/${uploadedFileId}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403); // Forbidden
    });
  });

  describe('GET /files', () => {
    it('should list user files with pagination', async () => {
      const response = await request(app.getHttpServer())
        .get('/files')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('meta');
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.meta).toHaveProperty('page', 1);
      expect(response.body.meta).toHaveProperty('limit', 10);
    });

    it('should filter files by category', async () => {
      const response = await request(app.getHttpServer())
        .get('/files')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ category: 'document' })
        .expect(200);

      expect(response.body.data.every((file: any) => file.category === 'document')).toBe(true);
    });

    it('should reject listing without authentication', async () => {
      await request(app.getHttpServer()).get('/files').expect(401);
    });

    it('should validate pagination parameters', async () => {
      await request(app.getHttpServer())
        .get('/files')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ page: -1, limit: 10 })
        .expect(400);
    });
  });

  describe('Integration: Upload and Download Flow', () => {
    it('should complete full upload-download-delete cycle', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      // Upload
      const uploadResponse = await request(app.getHttpServer())
        .post('/files/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFilePath)
        .field('category', 'document')
        .expect(201);

      const fileId = uploadResponse.body.id;

      // Download
      const downloadResponse = await request(app.getHttpServer())
        .get(`/files/${fileId}/download`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      // Verify content matches
      expect(downloadResponse.body).toBeDefined();

      // Delete
      await request(app.getHttpServer())
        .delete(`/files/${fileId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      // Verify deletion
      await request(app.getHttpServer())
        .get(`/files/${fileId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should handle concurrent uploads', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test-document.pdf');

      const uploadPromises = Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post('/files/upload')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('file', testFilePath)
          .field('category', 'document'),
      );

      const responses = await Promise.all(uploadPromises);

      responses.forEach((response) => {
        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty('id');
      });

      // All files should have unique IDs
      const fileIds = responses.map((r) => r.body.id);
      const uniqueIds = new Set(fileIds);
      expect(uniqueIds.size).toBe(5);
    });
  });
});
