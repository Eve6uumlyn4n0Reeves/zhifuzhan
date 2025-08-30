import { Inject, Injectable } from '@nestjs/common';
import { HttpHealthIndicator } from '@nestjs/terminus';
import { checkDatabaseHealth, Database } from '@payment-platform/database';
import Redis from 'ioredis';
import { collectDefaultMetrics, Counter, Gauge, Histogram, register } from 'prom-client';
import { DATABASE_CONNECTION } from '../database/database.module';

export interface HealthCheck {
  status: 'ok' | 'degraded' | 'down';
  checks: Record<string, 'ok' | 'degraded' | 'down'>;
  meta: {
    timestamp: string;
    uptime: number;
    version: string;
  };
}

export interface Metrics {
  uptime: number;
  memory: NodeJS.MemoryUsage;
  cpu: {
    user: number;
    system: number;
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly http: HttpHealthIndicator,
  ) { }

  // 初始化 Prometheus 默认进程指标（只初始化一次）
  private static initialized = false;
  // HTTP 指标在全局 MetricsInterceptor 中统一采集，避免重复定义
  // 保留进程与资源型指标在此模块
  private static processUptimeGauge = new Gauge({
    name: 'process_uptime_seconds',
    help: 'Process uptime in seconds',
  });

  private ensureMetrics() {
    if (!HealthService.initialized) {
      collectDefaultMetrics();
      // Registry has static metrics; custom ones are defined above
      HealthService.initialized = true;
    }
    // update gauges that are not auto-collected
    HealthService.processUptimeGauge.set(process.uptime());
  }

  async checkHealth(): Promise<HealthCheck> {
    const checks: Record<string, 'ok' | 'degraded' | 'down'> = {};

    // 检查数据库
    try {
      const dbHealthy = await checkDatabaseHealth();
      checks.db = dbHealthy ? 'ok' : 'down';
    } catch (error) {
      checks.db = 'down';
    }

    // 检查Redis（使用 ioredis ping）
    try {
      const redisUrl = process.env.REDIS_URL;
      let redis: Redis | null = null as any;
      if (redisUrl) {
        redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      } else if (process.env.REDIS_HOST) {
        redis = new Redis({
          host: process.env.REDIS_HOST,
          port: parseInt(process.env.REDIS_PORT || '6379'),
          password: process.env.REDIS_PASSWORD,
          db: parseInt(process.env.REDIS_DB || '0'),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
        });
      }
      if (redis) {
        await redis.connect();
        const pong = await redis.ping();
        checks.redis = pong ? 'ok' : 'down';
        await redis.quit();
      }
    } catch (_) {
      checks.redis = 'down';
    }

    // 检查Keycloak（Terminus HTTP 检查）
    try {
      const kc = process.env.KEYCLOAK_URL;
      const realm = process.env.KEYCLOAK_REALM || 'master';
      if (kc) {
        const openidCfg = `${kc}/realms/${realm}/.well-known/openid-configuration`;
        await this.http.pingCheck('keycloak', openidCfg);
        checks.keycloak = 'ok';
      }
    } catch (_) {
      checks.keycloak = 'down';
    }

    // 确定整体状态
    const hasDown = Object.values(checks).includes('down');
    const hasDegraded = Object.values(checks).includes('degraded');

    let status: 'ok' | 'degraded' | 'down';
    if (hasDown) {
      status = 'down';
    } else if (hasDegraded) {
      status = 'degraded';
    } else {
      status = 'ok';
    }

    return {
      status,
      checks,
      meta: {
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: '1.0.0',
      },
    };
  }

  async getMetrics(): Promise<string> {
    this.ensureMetrics();
    // 由 prom-client 统一输出文本格式
    return await register.metrics();
  }
}
