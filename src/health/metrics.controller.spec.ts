import { Test, TestingModule } from '@nestjs/testing';
import { MetricsController } from './metrics.controller';

describe('MetricsController', () => {
  let controller: MetricsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MetricsController],
    }).compile();

    controller = module.get<MetricsController>(MetricsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getMetrics', () => {
    it('should return Prometheus metrics string', async () => {
      const result = await controller.getMetrics();

      expect(typeof result).toBe('string');
      // Should contain default Node.js metrics
      expect(result).toContain('process_cpu');
      expect(result).toContain('nodejs_heap');
    });

    it('should include custom metric definitions', async () => {
      const result = await controller.getMetrics();

      expect(result).toContain('http_request_duration_seconds');
      expect(result).toContain('http_requests_total');
      expect(result).toContain('auth_failures_total');
      expect(result).toContain('queue_jobs_processed_total');
    });

    it('should track custom counters when incremented', async () => {
      controller.httpRequestTotal.inc({ method: 'GET', route: '/health', status_code: '200' });
      controller.authFailures.inc({ reason: 'invalid_token' });
      controller.queueJobsProcessed.inc({ queue: 'email', status: 'completed' });

      const result = await controller.getMetrics();

      expect(result).toContain('http_requests_total');
      expect(result).toContain('auth_failures_total');
      expect(result).toContain('queue_jobs_processed_total');
    });

    it('should track histogram observations', async () => {
      controller.httpRequestDuration.observe(
        { method: 'GET', route: '/health', status_code: '200' },
        0.05,
      );

      const result = await controller.getMetrics();

      expect(result).toContain('http_request_duration_seconds_bucket');
    });
  });
});
