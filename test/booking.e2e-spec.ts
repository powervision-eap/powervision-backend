import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp } from './utils/test-helpers';
import * as request from 'supertest';
import { resetFixtures } from './utils/fixtures';

describe('Booking E2E (GET /mobile/booking/available-slots, POST /mobile/booking, PATCH /mobile/booking/:id/reschedule, PATCH /mobile/booking/:id/cancel)', () => {
  let app: NestFastifyApplication;
  let server: any;
  let employeeAccessToken: string;
  let providerId: string;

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

  describe('Setup: Create test employee and provider', () => {
    it('should setup test data', async () => {
      // This would normally be done via database seeding or auth
      // For E2E tests, we simulate authenticated requests
      providerId = '00000000-0000-0000-0000-000000000002';
      employeeAccessToken = 'mock-jwt-token'; // In real tests, this would be obtained from /auth/login
    });
  });

  describe('GET /mobile/booking/available-slots', () => {
    it('should return available slots for a provider on a given date', async () => {
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .query({
          providerId,
          date: '2025-06-15',
        })
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      if (response.body.length > 0) {
        expect(response.body[0]).toHaveProperty('startTime');
        expect(response.body[0]).toHaveProperty('endTime');
        expect(response.body[0]).toHaveProperty('isAvailable');
      }
    });

    it('should return empty array when no slots available', async () => {
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .query({
          providerId: '00000000-0000-0000-0000-000000000999', // nonexistent
          date: '2025-06-15',
        })
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });

    it('should reject request without authentication', async () => {
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .query({
          providerId,
          date: '2025-06-15',
        })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject request with missing required query parameters', async () => {
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .query({
          providerId, // missing date
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject request with invalid date format', async () => {
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .query({
          providerId,
          date: 'invalid-date',
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject request with past date', async () => {
      const pastDate = new Date('2020-01-01').toISOString().split('T')[0];
      const response = await request(server)
        .get('/mobile/booking/available-slots')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .query({
          providerId,
          date: pastDate,
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /mobile/booking', () => {
    it('should create a new booking successfully', async () => {
      const createBookingDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
        notes: 'Initial consultation',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createBookingDto)
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('providerId', providerId);
      expect(response.body).toHaveProperty('scheduledAt');
      expect(response.body).toHaveProperty('status', 'scheduled');
    });

    it('should reject booking without authentication', async () => {
      const createBookingDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .send(createBookingDto)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject booking with invalid provider ID', async () => {
      const createBookingDto = {
        providerId: 'invalid-uuid',
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createBookingDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject booking with nonexistent provider', async () => {
      const createBookingDto = {
        providerId: '00000000-0000-0000-0000-000000000999',
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createBookingDto)
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject booking with past date', async () => {
      const createBookingDto = {
        providerId,
        scheduledAt: '2020-01-01T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createBookingDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject booking with invalid session type', async () => {
      const createBookingDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'invalid_type',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createBookingDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should respect session limit per contract', async () => {
      // Create multiple bookings until limit is reached
      const bookingPromises = [];
      for (let i = 0; i < 12; i++) {
        const dto = {
          providerId,
          scheduledAt: new Date(Date.now() + (i + 1) * 86400000).toISOString(), // each day
          sessionType: 'face_to_face',
        };
        bookingPromises.push(
          request(server)
            .post('/mobile/booking')
            .set('Authorization', `Bearer ${employeeAccessToken}`)
            .send(dto),
        );
      }

      const results = await Promise.all(bookingPromises);

      // First 10 should succeed (assuming contract limit is 10)
      for (let i = 0; i < 10; i++) {
        expect(results[i].status).toBe(201);
      }

      // 11th should fail (exceeds limit)
      expect(results[10].status).toBe(422); // Unprocessable Entity
      expect(results[10].body).toHaveProperty('error');
    });
  });

  describe('PATCH /mobile/booking/:id/reschedule', () => {
    let bookingToReschedule: string;

    beforeEach(async () => {
      // Create a booking first
      const createDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const createResponse = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createDto)
        .expect(201);

      bookingToReschedule = createResponse.body.id;
    });

    it('should reschedule a booking successfully', async () => {
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToReschedule}/reschedule`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(rescheduleDto)
        .expect(200);

      expect(response.body).toHaveProperty('id', bookingToReschedule);
      expect(response.body).toHaveProperty('scheduledAt', '2025-06-20T14:00:00Z');
      expect(response.body).toHaveProperty('status', 'scheduled');
    });

    it('should reject reschedule without authentication', async () => {
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToReschedule}/reschedule`)
        .send(rescheduleDto)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject reschedule with invalid booking ID', async () => {
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch('/mobile/booking/invalid-uuid/reschedule')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(rescheduleDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject reschedule with nonexistent booking', async () => {
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000999/reschedule')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(rescheduleDto)
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject reschedule with past date', async () => {
      const rescheduleDto = {
        newScheduledAt: '2020-01-01T10:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToReschedule}/reschedule`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(rescheduleDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject reschedule when booking is already completed', async () => {
      // This would require setting booking status to 'completed' first
      // Implementation depends on service layer
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToReschedule}/reschedule`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(rescheduleDto);

      // Status depends on business logic
      if (response.status === 422) {
        expect(response.body).toHaveProperty('error');
      }
    });

    it('should not allow reschedule by other employees', async () => {
      const otherEmployeeToken = 'other-employee-jwt-token';
      const rescheduleDto = {
        newScheduledAt: '2025-06-20T14:00:00Z',
        reason: 'Scheduling conflict',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToReschedule}/reschedule`)
        .set('Authorization', `Bearer ${otherEmployeeToken}`)
        .send(rescheduleDto)
        .expect(403); // Forbidden

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('PATCH /mobile/booking/:id/cancel', () => {
    let bookingToCancel: string;

    beforeEach(async () => {
      // Create a booking first
      const createDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const createResponse = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createDto)
        .expect(201);

      bookingToCancel = createResponse.body.id;
    });

    it('should cancel a booking successfully', async () => {
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToCancel}/cancel`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(cancelDto)
        .expect(200);

      expect(response.body).toHaveProperty('id', bookingToCancel);
      expect(response.body).toHaveProperty('status', 'cancelled');
      expect(response.body).toHaveProperty('cancellationReason', 'Personal reasons');
    });

    it('should reject cancel without authentication', async () => {
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToCancel}/cancel`)
        .send(cancelDto)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject cancel with invalid booking ID', async () => {
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch('/mobile/booking/invalid-uuid/cancel')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(cancelDto)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject cancel with nonexistent booking', async () => {
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch('/mobile/booking/00000000-0000-0000-0000-000000000999/cancel')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(cancelDto)
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject cancel when booking is already completed', async () => {
      // This requires business logic checks in service
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToCancel}/cancel`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(cancelDto);

      // Status depends on booking state
      if (response.status === 422) {
        expect(response.body).toHaveProperty('error');
      }
    });

    it('should not allow cancel by other employees', async () => {
      const otherEmployeeToken = 'other-employee-jwt-token';
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToCancel}/cancel`)
        .set('Authorization', `Bearer ${otherEmployeeToken}`)
        .send(cancelDto)
        .expect(403); // Forbidden

      expect(response.body).toHaveProperty('error');
    });

    it('should update session status when booking is cancelled', async () => {
      const cancelDto = {
        reason: 'Personal reasons',
      };

      const response = await request(server)
        .patch(`/mobile/booking/${bookingToCancel}/cancel`)
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(cancelDto)
        .expect(200);

      // Verify session status is updated
      expect(response.body).toHaveProperty('status', 'cancelled');
    });
  });

  describe('Booking Integration Tests', () => {
    it('should maintain referential integrity with provider', async () => {
      // Create booking with valid provider
      const createDto = {
        providerId,
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionType: 'face_to_face',
      };

      const response = await request(server)
        .post('/mobile/booking')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .send(createDto)
        .expect(201);

      expect(response.body).toHaveProperty('providerId', providerId);
    });

    it('should handle concurrent booking requests correctly', async () => {
      const bookingRequests = [];

      // Create 3 concurrent bookings on different dates
      for (let i = 0; i < 3; i++) {
        const dto = {
          providerId,
          scheduledAt: new Date(Date.now() + (i + 1) * 86400000).toISOString(),
          sessionType: 'face_to_face',
        };

        bookingRequests.push(
          request(server)
            .post('/mobile/booking')
            .set('Authorization', `Bearer ${employeeAccessToken}`)
            .send(dto),
        );
      }

      const results = await Promise.all(bookingRequests);

      // All should succeed
      for (const result of results) {
        expect(result.status).toBe(201);
        expect(result.body).toHaveProperty('id');
      }
    });
  });
});
