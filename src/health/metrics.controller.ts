import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@/common/decorators';
import { Registry, collectDefaultMetrics, Counter, Histogram } from 'prom-client';

/**
 * Prometheus metrics endpoint for Azure Monitor / Grafana
 * Exposes default Node.js metrics + custom application metrics
 *
 * Scraped by Prometheus via pod annotation:
 *   prometheus.io/scrape: "true"
 *   prometheus.io/port: "3000"
 *   prometheus.io/path: "/metrics"
 */
@ApiTags('Health')
@Controller('metrics')
export class MetricsController {
  private readonly registry: Registry;

  readonly httpRequestDuration: Histogram;
  readonly httpRequestTotal: Counter;
  readonly authFailures: Counter;
  readonly queueJobsProcessed: Counter;

  constructor() {
    this.registry = new Registry();

    // Collect default Node.js metrics (CPU, memory, event loop, GC)
    collectDefaultMetrics({ register: this.registry });

    // Custom metrics
    this.httpRequestDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [this.registry],
    });

    this.httpRequestTotal = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.authFailures = new Counter({
      name: 'auth_failures_total',
      help: 'Total number of authentication failures',
      labelNames: ['reason'],
      registers: [this.registry],
    });

    this.queueJobsProcessed = new Counter({
      name: 'queue_jobs_processed_total',
      help: 'Total number of BullMQ jobs processed',
      labelNames: ['queue', 'status'],
      registers: [this.registry],
    });
  }

  @Get()
  @Public()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Prometheus metrics' })
  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
