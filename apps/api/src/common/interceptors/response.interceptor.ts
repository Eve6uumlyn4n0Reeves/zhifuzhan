import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FastifyRequest } from 'fastify';
import { ApiResponse } from '@payment-platform/shared';

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const requestId = (request.headers['x-request-id'] as string) || this.generateRequestId();

    return next.handle().pipe(
      map((data) => {
        // 如果数据已经是 ApiResponse 格式，直接返回
        if (data && typeof data === 'object' && 'success' in data && 'meta' in data) {
          return {
            ...data,
            meta: {
              ...data.meta,
              requestId,
            },
          };
        }

        // 否则包装成 ApiResponse 格式
        return {
          success: true,
          data,
          meta: {
            requestId,
            timestamp: new Date().toISOString(),
            version: '1.0.0',
          },
        };
      }),
    );
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
