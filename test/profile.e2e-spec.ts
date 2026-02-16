import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp } from './utils/test-helpers';
import * as request from 'supertest';
import { resetFixtures } from './utils/fixtures';

describe('Profile E2E (GET /mobile/profile, PATCH /mobile/profile)', () => {
  let app: NestFastifyApplication;
  let server: any;
  let employeeAccessToken: string;
  let employeeId: string;
  let otherEmployeeAccessToken: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    resetFixtures();
    // In real tests, these tokens would come from authenticated login
    employeeId = '00000000-0000-0000-0000-000000000001';
    employeeAccessToken = 'employee-jwt-token';
    otherEmployeeAccessToken = 'other-employee-jwt-token';
  });

  describe('GET /mobile/profile', () => {
    it('should return authenticated employee profile', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', employeeId);
      expect(response.body).toHaveProperty('firstName');
      expect(response.body).toHaveProperty('lastName');
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('employeeNumber');
    });

    it('should include contact information in profile', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('phone');
      expect(response.body).toHaveProperty('email');
      expect(typeof response.body.email).toBe('string');
    });

    it('should include personal details in profile', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      if ('dateOfBirth' in response.body) {
        expect(response.body.dateOfBirth).toBeTruthy();
      }
      if ('gender' in response.body) {
        expect(['M', 'F', 'Other', null].includes(response.body.gender)).toBe(true);
      }
      if ('civilStatus' in response.body) {
        expect(['Single', 'Married', 'Widowed', null].includes(response.body.civilStatus)).toBe(
          true,
        );
      }
    });

    it('should include emergency contact information', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      if ('emergencyContactName' in response.body) {
        expect(typeof response.body.emergencyContactName).toBe('string');
      }
      if ('emergencyContactPhone' in response.body) {
        expect(typeof response.body.emergencyContactPhone).toBe('string');
      }
    });

    it('should include avatar URL if available', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      if ('avatarUrl' in response.body) {
        expect(
          response.body.avatarUrl === null || typeof response.body.avatarUrl === 'string',
        ).toBe(true);
      }
    });

    it('should reject profile request without authentication', async () => {
      const response = await request(server).get('/mobile/profile').expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile request with invalid token', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile request without bearer token', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `${employeeAccessToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return employee-specific data only', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      // Should contain employee data but NOT internal fields
      expect(response.body).not.toHaveProperty('passwordHash');
      expect(response.body).not.toHaveProperty('createdBy');
      expect(response.body).not.toHaveProperty('updatedBy');
      // Password should not be exposed
      expect(Object.keys(response.body).every((k) => !k.toLowerCase().includes('password'))).toBe(
        true,
      );
    });

    it('should include department and position information', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('department');
      expect(response.body).toHaveProperty('position');
    });

    it('should have proper data types in response', async () => {
      const response = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      expect(typeof response.body.id).toBe('string');
      expect(typeof response.body.firstName).toBe('string');
      expect(typeof response.body.lastName).toBe('string');
      expect(typeof response.body.email).toBe('string');
      expect(typeof response.body.employeeNumber).toBe('string');
    });
  });

  describe('PATCH /mobile/profile', () => {
    it('should update employee profile successfully', async () => {
      const updateDto = {
        firstName: 'John',
        lastName: 'Updated',
        phone: '+639170000999',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      expect(response.body).toHaveProperty('id', employeeId);
      expect(response.body).toHaveProperty('firstName', 'John');
      expect(response.body).toHaveProperty('lastName', 'Updated');
      expect(response.body).toHaveProperty('phone', '+639170000999');
    });

    it('should update only provided fields', async () => {
      const updateDto = {
        firstName: 'Jane',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      expect(response.body).toHaveProperty('firstName', 'Jane');
      // Other fields should remain unchanged
      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email');
    });

    it('should update personal details', async () => {
      const updateDto = {
        dateOfBirth: '1990-05-15',
        gender: 'F',
        civilStatus: 'Married',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      expect(response.body).toHaveProperty('dateOfBirth', '1990-05-15');
      expect(response.body).toHaveProperty('gender', 'F');
      expect(response.body).toHaveProperty('civilStatus', 'Married');
    });

    it('should update emergency contact information', async () => {
      const updateDto = {
        emergencyContactName: 'Jane Doe',
        emergencyContactPhone: '+639175551234',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      expect(response.body).toHaveProperty('emergencyContactName', 'Jane Doe');
      expect(response.body).toHaveProperty('emergencyContactPhone', '+639175551234');
    });

    it('should validate phone number format', async () => {
      const updateDto = {
        phone: 'invalid-phone',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should validate email format if updating email', async () => {
      const updateDto = {
        email: 'invalid-email',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile update without authentication', async () => {
      const updateDto = {
        firstName: 'Jane',
      };

      const response = await request(server).patch('/mobile/profile').send(updateDto).expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject profile update with invalid token', async () => {
      const updateDto = {
        firstName: 'Jane',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', 'Bearer invalid-token')
        .send(updateDto)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should not allow updating sensitive fields', async () => {
      const updateDto = {
        firstName: 'John',
        role: 'admin', // Should not be updatable
        passwordHash: 'fake-hash', // Should not be updatable
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      // Should update firstName but ignore sensitive fields
      expect(response.body).toHaveProperty('firstName', 'John');
      expect(response.body.role).not.toBe('admin');
    });

    it('should validate civil status values', async () => {
      const updateDto = {
        civilStatus: 'Invalid',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should validate gender values', async () => {
      const updateDto = {
        gender: 'Invalid',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should validate date of birth format', async () => {
      const updateDto = {
        dateOfBirth: 'invalid-date',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should not allow future date of birth', async () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);

      const updateDto = {
        dateOfBirth: futureDate.toISOString().split('T')[0],
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should update without request body', async () => {
      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send({})
        .expect(200);

      // Should return current profile unchanged
      expect(response.body).toHaveProperty('id', employeeId);
    });

    it('should not allow one employee to update another profile', async () => {
      const updateDto = {
        firstName: 'Hacked',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${otherEmployeeAccessToken}`)
        .send(updateDto)
        .expect(200); // Succeeds but updates their own profile, not the original employee

      // Should update the profile of the authenticated user, not the original employee
      expect(response.body).toHaveProperty('id');
      expect(response.body.id).not.toBe(employeeId); // Different user
    });
  });

  describe('Profile Integration Tests', () => {
    it('should persist profile updates', async () => {
      // Update profile
      const updateDto = {
        firstName: 'Persistent',
        lastName: 'Update',
      };

      await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      // Fetch profile again
      const getResponse = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      // Should see updated values
      expect(getResponse.body).toHaveProperty('firstName', 'Persistent');
      expect(getResponse.body).toHaveProperty('lastName', 'Update');
    });

    it('should handle multiple concurrent profile updates gracefully', async () => {
      const updates = [
        { firstName: 'Update1' },
        { lastName: 'Update2' },
        { phone: '+639170000001' },
      ];

      const responses = await Promise.all(
        updates.map((update) =>
          request(server)
            .patch('/mobile/profile')
            .set('Authorization', `Bearer ${employeeAccessToken}`)
            .send(update),
        ),
      );

      // All should succeed
      for (const response of responses) {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('id');
      }

      // Final profile should reflect last update
      const finalResponse = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      expect(finalResponse.body).toHaveProperty('id');
    });

    it('should maintain data integrity across updates', async () => {
      // Get initial profile
      const initialResponse = await request(server)
        .get('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(200);

      const initialId = initialResponse.body.id;
      const initialEmail = initialResponse.body.email;

      // Update profile
      const updateDto = {
        firstName: 'Updated',
      };

      const updateResponse = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      // ID and email should not change
      expect(updateResponse.body).toHaveProperty('id', initialId);
      expect(updateResponse.body).toHaveProperty('email', initialEmail);
    });

    it('should return updated timestamp after profile update', async () => {
      const updateDto = {
        firstName: 'NewName',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(200);

      if ('updatedAt' in response.body) {
        expect(response.body.updatedAt).toBeTruthy();
        // updatedAt should be recent
        const updateTime = new Date(response.body.updatedAt);
        const now = new Date();
        expect(now.getTime() - updateTime.getTime()).toBeLessThan(5000); // Within 5 seconds
      }
    });
  });

  describe('Profile Data Validation', () => {
    it('should reject empty first name', async () => {
      const updateDto = {
        firstName: '',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject empty last name', async () => {
      const updateDto = {
        lastName: '',
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should enforce maximum field lengths', async () => {
      const updateDto = {
        firstName: 'A'.repeat(256), // Exceeds typical max length
      };

      const response = await request(server)
        .patch('/mobile/profile')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(updateDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });
});
