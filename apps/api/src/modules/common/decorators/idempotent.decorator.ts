import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { IdempotencyScopeType } from '@payment-platform/database';

export const IDEMPOTENT_KEY = 'idempotent';

export interface IdempotentOptions {
  scope: IdempotencyScopeType;
  keyHeader?: string; // 默认 'idempotency-key'
  expiresInMinutes?: number; // 默认 60 分钟
  required?: boolean; // 是否必须提供幂等键，默认 true
}

/**
 * 幂等性装饰器
 * 用于标记需要幂等性保护的接口
 */
export const Idempotent = (options: IdempotentOptions) => {
  return SetMetadata(IDEMPOTENT_KEY, options);
};

/**
 * 幂等键参数装饰器
 * 用于从请求中提取幂等键
 */
export const IdempotencyKey = createParamDecorator(
  (keyHeader: string = 'idempotency-key', ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    return request.headers[keyHeader.toLowerCase()] as string;
  },
);

/**
 * 幂等性结果参数装饰器
 * 用于获取幂等性检查的结果
 */
export const IdempotencyResult = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    return (request as any).idempotencyResult;
  },
);
