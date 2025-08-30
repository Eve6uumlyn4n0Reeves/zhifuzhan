import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IdempotencyStatus } from '@payment-platform/database';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Observable, of, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { IDEMPOTENT_KEY, IdempotentOptions } from '../decorators/idempotent.decorator';
import { IdempotencyService } from '../services/idempotency.service';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly idempotencyService: IdempotencyService,
    private readonly reflector: Reflector,
  ) { }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const options = this.reflector.get<IdempotentOptions>(
      IDEMPOTENT_KEY,
      context.getHandler(),
    );

    // 如果没有标记为幂等，直接执行
    if (!options) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const response = context.switchToHttp().getResponse<FastifyReply>();

    try {
      // 获取幂等键
      const keyHeader = options.keyHeader || 'idempotency-key';
      const idempotencyKey = request.headers[keyHeader.toLowerCase()] as string;

      if (!idempotencyKey) {
        if (options.required !== false) {
          throw new BadRequestException(`Missing ${keyHeader} header`);
        }
        // 如果不是必需的，直接执行
        return next.handle();
      }

      // 验证幂等键格式
      if (!this.isValidIdempotencyKey(idempotencyKey)) {
        throw new BadRequestException('Invalid idempotency key format');
      }

      // 获取用户ID（如果有）
      const userId = (request as any).user?.id;

      // 检查幂等性
      const idempotencyResult = await this.idempotencyService.checkOrCreate({
        key: idempotencyKey,
        scope: options.scope,
        userId,
        requestMethod: request.method,
        requestPath: request.url,
        requestHeaders: this.extractImportantHeaders(request.headers),
        requestBody: request.body,
        expiresInMinutes: options.expiresInMinutes,
      });

      // 将结果附加到请求对象，供装饰器使用
      (request as any).idempotencyResult = idempotencyResult;

      if (!idempotencyResult.isNew) {
        // 重复请求的处理
        switch (idempotencyResult.status) {
          case IdempotencyStatus.COMPLETED:
            // 返回之前的响应，并标记头部 Idempotent-Replayed
            this.logger.log(`Returning cached response for idempotency key: ${idempotencyKey}`);
            response.header('Idempotent-Replayed', 'true');
            return of(idempotencyResult.existingResponse);

          case IdempotencyStatus.PROCESSING:
            // 正在处理中，返回冲突错误
            throw new ConflictException('Request is currently being processed');

          case IdempotencyStatus.FAILED:
            // 之前失败了，允许重试
            await this.idempotencyService.updateStatus(
              idempotencyResult.idempotencyId,
              IdempotencyStatus.PROCESSING
            );
            break;
        }
      }

      // 执行实际的处理逻辑
      return next.handle().pipe(
        tap(async (responseData) => {
          // 成功响应，更新幂等键状态
          try {
            await this.idempotencyService.updateStatus(
              idempotencyResult.idempotencyId,
              IdempotencyStatus.COMPLETED,
              {
                responseCode: '200',
                responseBody: responseData,
                resourceId: this.extractResourceId(responseData),
                resourceType: this.extractResourceType(options.scope),
              }
            );
          } catch (error) {
            this.logger.error('Failed to update idempotency status on success', error);
          }
        }),
        catchError(async (error) => {
          // 错误响应，更新幂等键状态
          try {
            await this.idempotencyService.updateStatus(
              idempotencyResult.idempotencyId,
              IdempotencyStatus.FAILED,
              {
                errorMessage: error.message || 'Unknown error',
                responseCode: error.status?.toString() || '500',
              }
            );
          } catch (updateError) {
            this.logger.error('Failed to update idempotency status on error', updateError);
          }

          return throwError(() => error);
        })
      );

    } catch (error) {
      this.logger.error('Idempotency check failed', {
        path: request.url,
        method: request.method,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 验证幂等键格式
   */
  private isValidIdempotencyKey(key: string): boolean {
    // 基本格式验证：长度、字符集等
    if (!key || key.length < 8 || key.length > 255) {
      return false;
    }

    // 只允许字母、数字、连字符、下划线
    const validPattern = /^[a-zA-Z0-9\-_]+$/;
    return validPattern.test(key);
  }

  /**
   * 提取重要的请求头
   */
  private extractImportantHeaders(headers: Record<string, any>): Record<string, string> {
    const important = ['content-type', 'authorization', 'x-api-key', 'user-agent'];
    const result: Record<string, string> = {};

    for (const key of important) {
      if (headers[key]) {
        result[key] = headers[key];
      }
    }

    return result;
  }

  /**
   * 从响应中提取资源ID
   */
  private extractResourceId(responseData: any): string | undefined {
    if (!responseData || typeof responseData !== 'object') {
      return undefined;
    }

    // 尝试从常见的字段中提取ID
    const idFields = ['id', 'paymentId', 'orderId', 'userId', 'resourceId'];

    for (const field of idFields) {
      if (responseData[field]) {
        return responseData[field];
      }

      // 检查嵌套的 data 对象
      if (responseData.data && responseData.data[field]) {
        return responseData.data[field];
      }
    }

    return undefined;
  }

  /**
   * 根据作用域确定资源类型
   */
  private extractResourceType(scope: string): string {
    const typeMap: Record<string, string> = {
      'payment': 'payment',
      'order': 'order',
      'refund': 'refund',
      'inventory': 'inventory_item',
      'user_registration': 'user',
      'password_reset': 'password_reset_token',
    };

    return typeMap[scope] || scope;
  }
}
