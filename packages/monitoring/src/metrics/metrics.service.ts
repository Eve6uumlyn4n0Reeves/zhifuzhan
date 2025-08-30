import { Injectable } from '@nestjs/common';
import * as promClient from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry: promClient.Registry;
  private readonly httpRequestDuration: promClient.Histogram;
  private readonly httpRequestTotal: promClient.Counter;
  private readonly dbQueryDuration: promClient.Histogram;
  private readonly cacheHits: promClient.Counter;
  private readonly cacheMisses: promClient.Counter;
  private readonly jobQueueSize: promClient.Gauge;
  private readonly jobProcessingDuration: promClient.Histogram;
  private readonly errorTotal: promClient.Counter;

  constructor() {
    this.registry = new promClient.Registry();
    
    // Collect default metrics
    promClient.collectDefaultMetrics({ register: this.registry });

    // HTTP metrics
    this.httpRequestDuration = new promClient.Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
      registers: [this.registry],
    });

    this.httpRequestTotal = new promClient.Counter({
      name: 'http_request_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status'],
      registers: [this.registry],
    });

    // Database metrics
    this.dbQueryDuration = new promClient.Histogram({
      name: 'db_query_duration_seconds',
      help: 'Duration of database queries in seconds',
      labelNames: ['operation', 'table'],
      buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
      registers: [this.registry],
    });

    // Cache metrics
    this.cacheHits = new promClient.Counter({
      name: 'cache_hits_total',
      help: 'Total number of cache hits',
      labelNames: ['cache_name'],
      registers: [this.registry],
    });

    this.cacheMisses = new promClient.Counter({
      name: 'cache_misses_total',
      help: 'Total number of cache misses',
      labelNames: ['cache_name'],
      registers: [this.registry],
    });

    // Job queue metrics
    this.jobQueueSize = new promClient.Gauge({
      name: 'job_queue_size',
      help: 'Current size of job queue',
      labelNames: ['queue_name', 'status'],
      registers: [this.registry],
    });

    this.jobProcessingDuration = new promClient.Histogram({
      name: 'job_processing_duration_seconds',
      help: 'Duration of job processing in seconds',
      labelNames: ['job_type', 'status'],
      buckets: [0.1, 0.5, 1, 5, 10, 30, 60, 120, 300],
      registers: [this.registry],
    });

    // Error metrics
    this.errorTotal = new promClient.Counter({
      name: 'error_total',
      help: 'Total number of errors',
      labelNames: ['type', 'severity'],
      registers: [this.registry],
    });
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  recordHttpRequest(method: string, route: string, status: number, duration: number): void {
    this.httpRequestDuration.observe(
      { method, route, status: status.toString() },
      duration / 1000, // Convert to seconds
    );
    this.httpRequestTotal.inc({ method, route, status: status.toString() });
  }

  recordDbQuery(operation: string, table: string, duration: number): void {
    this.dbQueryDuration.observe(
      { operation, table },
      duration / 1000, // Convert to seconds
    );
  }

  recordCacheHit(cacheName: string): void {
    this.cacheHits.inc({ cache_name: cacheName });
  }

  recordCacheMiss(cacheName: string): void {
    this.cacheMisses.inc({ cache_name: cacheName });
  }

  setJobQueueSize(queueName: string, status: string, size: number): void {
    this.jobQueueSize.set({ queue_name: queueName, status }, size);
  }

  recordJobProcessing(jobType: string, status: 'success' | 'failure', duration: number): void {
    this.jobProcessingDuration.observe(
      { job_type: jobType, status },
      duration / 1000, // Convert to seconds
    );
  }

  recordError(type: string, severity: 'low' | 'medium' | 'high' | 'critical'): void {
    this.errorTotal.inc({ type, severity });
  }

  // Business metrics
  recordPaymentProcessed(amount: number, currency: string, status: 'success' | 'failure'): void {
    // This would be implemented with specific payment metrics
  }

  recordOrderCreated(amount: number): void {
    // This would be implemented with specific order metrics
  }

  recordUserRegistration(): void {
    // This would be implemented with specific user metrics
  }
}
