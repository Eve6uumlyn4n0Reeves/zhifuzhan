import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { collectDefaultMetrics, Counter, Histogram, register } from 'prom-client';
import { shutdownOpenTelemetry, startOpenTelemetry } from './otel';
import { WorkerModule } from './worker.module';

async function bootstrap() {
  const logger = new Logger('WorkerBootstrap');

  try {
    await startOpenTelemetry();
    const app = await NestFactory.create(WorkerModule, {
      logger: ['log', 'error', 'warn', 'debug', 'verbose'],
    });

    const configService = app.get(ConfigService);

    // 全局验证管道
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        disableErrorMessages: false,
      })
    );

    // 启用CORS（如果需要）
    app.enableCors({
      origin: configService.get<string>('CORS_ORIGIN', '*'),
      credentials: true,
    });

    // 设置全局前缀
    app.setGlobalPrefix('api/v1');

    // Prometheus 指标
    collectDefaultMetrics();
    const jobProcessed = new Counter({ name: 'worker_jobs_processed_total', help: 'Total jobs processed', labelNames: ['queue', 'name', 'status'] });
    const jobDuration = new Histogram({ name: 'worker_job_duration_seconds', help: 'Job duration seconds', labelNames: ['queue', 'name', 'status'], buckets: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10] });

    // 简单 /metrics 路由
    const httpAdapter = app.getHttpAdapter();
    httpAdapter.getInstance().get('/api/v1/metrics', async (_req: any, reply: any) => {
      reply.header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
      reply.send(await register.metrics());
    });

    // 获取端口配置
    const port = configService.get<number>('WORKER_PORT', 3001);
    const host = configService.get<string>('WORKER_HOST', '0.0.0.0');

    // 启动应用
    await app.listen(port, host);

    logger.log(`🚀 Worker application is running on: http://${host}:${port}`);
    logger.log(`📊 Worker dashboard: http://${host}:${port}/api/v1/worker/health`);
    logger.log(`📈 Queue stats: http://${host}:${port}/api/v1/worker/stats`);

    // 优雅关闭处理
    process.on('SIGTERM', async () => {
      logger.log('SIGTERM received, shutting down gracefully...');
      await app.close();
      await shutdownOpenTelemetry();
      process.exit(0);
    });

    process.on('SIGINT', async () => {
      logger.log('SIGINT received, shutting down gracefully...');
      await app.close();
      await shutdownOpenTelemetry();
      process.exit(0);
    });

    // 未捕获异常处理
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start worker application:', error);
    process.exit(1);
  }
}

bootstrap();
