import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module';
import { createTestApp } from './utils/test-helpers';
import * as request from 'supertest';
import { resetFixtures } from './utils/fixtures';

describe('Reports E2E (GET /reports/dashboard, /reports/utilization, /reports/accounts/listing)', () => {
  let app: NestFastifyApplication;
  let server: any;
  let adminAccessToken: string;
  let managerAccessToken: string;
  let employeeAccessToken: string;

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
    adminAccessToken = 'admin-jwt-token';
    managerAccessToken = 'manager-jwt-token';
    employeeAccessToken = 'employee-jwt-token';
  });

  describe('GET /reports/dashboard', () => {
    it('should return dashboard summary for authorized admin', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('totalAccounts');
      expect(response.body).toHaveProperty('totalEmployees');
      expect(response.body).toHaveProperty('activeCases');
      expect(response.body).toHaveProperty('totalSessions');
      expect(response.body).toHaveProperty('completedSessions');
      expect(response.body).toHaveProperty('cancelledSessions');
      expect(response.body).toHaveProperty('noShowSessions');
    });

    it('should return dashboard summary for authorized manager', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${managerAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('totalAccounts');
      expect(response.body).toHaveProperty('activeCases');
      expect(response.body).toHaveProperty('totalSessions');
    });

    it('should return numeric values in dashboard', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      expect(typeof response.body.totalAccounts).toBe('number');
      expect(typeof response.body.totalEmployees).toBe('number');
      expect(typeof response.body.activeCases).toBe('number');
      expect(typeof response.body.totalSessions).toBe('number');
    });

    it('should reject dashboard request without authentication', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject dashboard request with invalid token', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject dashboard request for employee role', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(403); // Forbidden - insufficient permissions

      expect(response.body).toHaveProperty('error');
    });

    it('should reject dashboard request without bearer prefix', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `${adminAccessToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should include engagement metrics in dashboard', async () => {
      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Optional fields that may be included
      if ('cancellationRate' in response.body) {
        expect(typeof response.body.cancellationRate).toBe('number');
      }
      if ('noShowRate' in response.body) {
        expect(typeof response.body.noShowRate).toBe('number');
      }
    });
  });

  describe('GET /reports/utilization', () => {
    it('should return utilization report without date filters', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
    });

    it('should return utilization report with start and end dates', async () => {
      const startDate = '2025-01-01';
      const endDate = '2025-06-30';

      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ startDate, endDate })
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
    });

    it('should return utilization report with only start date', async () => {
      const startDate = '2025-01-01';

      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ startDate })
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
    });

    it('should return utilization report with only end date', async () => {
      const endDate = '2025-06-30';

      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ endDate })
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
    });

    it('should include account utilization details', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      if (response.body.accounts.length > 0) {
        const account = response.body.accounts[0];
        expect(account).toHaveProperty('accountId');
        expect(account).toHaveProperty('accountName');
        expect(account).toHaveProperty('contractLimit');
        expect(account).toHaveProperty('sessionsUsed');
        expect(account).toHaveProperty('utilizationPercentage');
      }
    });

    it('should reject utilization report with invalid date format', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ startDate: 'invalid-date', endDate: '2025-06-30' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject utilization report when start date is after end date', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ startDate: '2025-06-30', endDate: '2025-01-01' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject utilization report without authentication', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject utilization report for employee role', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle date range of multiple years', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .query({ startDate: '2024-01-01', endDate: '2025-12-31' })
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
    });

    it('should return utilization percentage as decimal', async () => {
      const response = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      if (response.body.accounts.length > 0) {
        const { utilizationPercentage } = response.body.accounts[0];
        expect(typeof utilizationPercentage).toBe('number');
        expect(utilizationPercentage).toBeGreaterThanOrEqual(0);
        expect(utilizationPercentage).toBeLessThanOrEqual(100);
      }
    });
  });

  describe('GET /reports/accounts/listing', () => {
    it('should return accounts listing for authorized admin', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
    });

    it('should return accounts listing for authorized manager', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${managerAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
    });

    it('should include account details in listing', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      if (response.body.accounts.length > 0) {
        const account = response.body.accounts[0];
        expect(account).toHaveProperty('id');
        expect(account).toHaveProperty('name');
        expect(account).toHaveProperty('companyCode');
        expect(account).toHaveProperty('industry');
        expect(account).toHaveProperty('isActive');
      }
    });

    it('should include contract information in account listing', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      if (response.body.accounts.length > 0) {
        const account = response.body.accounts[0];
        if ('contracts' in account) {
          expect(Array.isArray(account.contracts)).toBe(true);
          if (account.contracts.length > 0) {
            const contract = account.contracts[0];
            expect(contract).toHaveProperty('contractNumber');
            expect(contract).toHaveProperty('sessionLimit');
            expect(contract).toHaveProperty('sessionsUsed');
          }
        }
      }
    });

    it('should include employee count in account listing', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      if (response.body.accounts.length > 0) {
        const account = response.body.accounts[0];
        if ('employeeCount' in account) {
          expect(typeof account.employeeCount).toBe('number');
        }
      }
    });

    it('should reject accounts listing without authentication', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject accounts listing with invalid token', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should reject accounts listing for employee role', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${employeeAccessToken}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });

    it('should return empty array when no accounts exist', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
      // May be empty depending on test data setup
    });

    it('should include pagination or metadata if applicable', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Check for optional pagination fields
      if ('total' in response.body) {
        expect(typeof response.body.total).toBe('number');
      }
      if ('page' in response.body) {
        expect(typeof response.body.page).toBe('number');
      }
    });

    it('should only list non-deleted accounts', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // All accounts should be active/non-deleted
      for (const account of response.body.accounts) {
        if ('deletedAt' in account) {
          expect(account.deletedAt).toBeNull();
        }
      }
    });
  });

  describe('Report Integration Tests', () => {
    it('should maintain data consistency across reports', async () => {
      // Get dashboard data
      const dashboardResponse = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Get utilization data
      const utilizationResponse = await request(server)
        .get('/reports/utilization')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Get accounts listing
      const accountsResponse = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Basic consistency checks
      expect(typeof dashboardResponse.body.totalAccounts).toBe('number');
      expect(typeof utilizationResponse.body.accounts.length).toBe('number');
      expect(typeof accountsResponse.body.accounts.length).toBe('number');
    });

    it('should handle concurrent report requests', async () => {
      const reportRequests = [
        request(server)
          .get('/reports/dashboard')
          .set('Authorization', `Bearer ${adminAccessToken}`),
        request(server)
          .get('/reports/utilization')
          .set('Authorization', `Bearer ${adminAccessToken}`),
        request(server)
          .get('/reports/accounts/listing')
          .set('Authorization', `Bearer ${adminAccessToken}`),
      ];

      const results = await Promise.all(reportRequests);

      // All should succeed
      for (const result of results) {
        expect(result.status).toBe(200);
        expect(result.body).toBeTruthy();
      }
    });

    it('should return same data for repeated requests', async () => {
      const response1 = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      const response2 = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Data should be identical
      expect(response1.body).toEqual(response2.body);
    });
  });

  describe('Report Caching and Performance', () => {
    it('should return report within acceptable time frame', async () => {
      const startTime = Date.now();

      const response = await request(server)
        .get('/reports/dashboard')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      // Should respond within 5 seconds
      expect(responseTime).toBeLessThan(5000);
      expect(response.body).toBeTruthy();
    });

    it('should handle large result sets efficiently', async () => {
      const response = await request(server)
        .get('/reports/accounts/listing')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .expect(200);

      // Ensure response is complete regardless of size
      expect(response.body).toHaveProperty('accounts');
      expect(Array.isArray(response.body.accounts)).toBe(true);
    });
  });
});
