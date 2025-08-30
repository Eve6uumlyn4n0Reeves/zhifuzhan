import helmet from '@fastify/helmet';
import fastifyRawBody from 'fastify-raw-body';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { MetricsInterceptor } from './common/interceptors/metrics.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { ValidationPipe } from './common/pipes/validation.pipe';
import { shutdownOpenTelemetry, startOpenTelemetry } from './otel';

async function bootstrap() {
  await startOpenTelemetry();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false, // 使用 pino logger
    })
  );

  // 使用 pino logger
  app.useLogger(app.get(Logger));

  // 全局前缀
  app.setGlobalPrefix('api/v1');

  // 安全头（生产环境建议在网关层补充严格 CSP）
  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  // 原始报文（用于支付回调验签）
  await app.register(fastifyRawBody, {
    field: 'rawBody',
    global: true,
    encoding: 'utf8',
    runFirst: true,
  } as any);

  // 全局验证管道
  app.useGlobalPipes(new ValidationPipe());

  // 全局拦截器
  app.useGlobalInterceptors(
    new MetricsInterceptor(),
    new LoggingInterceptor(),
    new ResponseInterceptor(),
  );

  // 全局异常过滤器
  app.useGlobalFilters(new GlobalExceptionFilter());

  // 启用关闭钩子
  app.enableShutdownHooks();

  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');

  const logger = app.get(Logger);
  logger.log(`🚀 API server is running on http://localhost:${port}/api/v1`);

  const close = async () => {
    await app.close();
    await shutdownOpenTelemetry();
    process.exit(0);
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
