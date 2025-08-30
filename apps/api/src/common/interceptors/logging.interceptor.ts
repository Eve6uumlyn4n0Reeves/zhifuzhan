import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const response = context.switchToHttp().getResponse<FastifyReply>();
    const startTime = Date.now();

    const requestId = (request.headers['x-request-id'] as string) || this.generateRequestId();
    const { method, url, ip } = request;
    const userAgent = request.headers['user-agent'];

    const span = trace.getSpan(context.active());
    const traceId = span?.spanContext().traceId;

    // 记录请求开始
    this.logger.log(`Incoming Request`, {
      requestId,
      traceId,
      method,
      url,
      ip,
      userAgent,
      timestamp: new Date().toISOString(),
    });

    return next.handle().pipe(
      tap({
        next: (data) => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode;

          // 记录成功响应
          this.logger.log(`Request Completed`, {
            requestId,
            traceId,
            method,
            url,
            statusCode,
            duration: `${duration}ms`,
            timestamp: new Date().toISOString(),
          });
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode || 500;

          // 记录错误响应
          this.logger.error(`Request Failed`, {
            requestId,
            traceId,
            method,
            url,
            statusCode,
            duration: `${duration}ms`,
            error: error.message,
            timestamp: new Date().toISOString(),
          });
        },
      }),
    );
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
