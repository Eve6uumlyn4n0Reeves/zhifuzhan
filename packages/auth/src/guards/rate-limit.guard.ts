import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus, Inject, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FastifyRequest, FastifyReply } from 'fastify';
import Redis from 'ioredis';

export interface RateLimitOptions {
  windowMs: number; // 时间窗口（毫秒）
  max: number; // 最大请求数
  message?: string; // 自定义错误消息
  keyGenerator?: (req: FastifyRequest) => string; // 自定义key生成器
  skipIf?: (req: FastifyRequest) => boolean; // 跳过条件
  blockDuration?: number; // 阻塞时长（毫秒），超过限制后的阻塞时间
}

export const RATE_LIMIT_KEY = 'rate-limit';

/**
 * 速率限制装饰器
 */
export const RateLimit = (options: RateLimitOptions) => {
  return (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      // 方法装饰器
      Reflect.defineMetadata(RATE_LIMIT_KEY, options, descriptor.value);
    } else {
      // 类装饰器
      Reflect.defineMetadata(RATE_LIMIT_KEY, options, target);
    }
  };
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private reflector: Reflector,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const response = context.switchToHttp().getResponse<FastifyReply>();

    // 获取速率限制配置
    const rateLimitOptions = this.reflector.getAllAndOverride<RateLimitOptions>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (!rateLimitOptions) {
      return true; // 没有配置速率限制，直接通过
    }

    // 检查跳过条件
    if (rateLimitOptions.skipIf && rateLimitOptions.skipIf(request)) {
      return true;
    }

    // 生成限制key
    const key = rateLimitOptions.keyGenerator
      ? rateLimitOptions.keyGenerator(request)
      : this.getDefaultKey(request);

    const now = Date.now();
    const windowMs = rateLimitOptions.windowMs;
    const maxRequests = rateLimitOptions.max;
    const blockDuration = rateLimitOptions.blockDuration || windowMs;

    try {
      // 检查是否在阻塞期内
      const blockKey = `${key}:blocked`;
      const isBlocked = await this.redis.get(blockKey);
      if (isBlocked) {
        const ttl = await this.redis.ttl(blockKey);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: rateLimitOptions.message || 'Too many requests - temporarily blocked',
            error: 'Too Many Requests',
            retryAfter: ttl,
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      // 使用 Redis 滑动窗口算法
      const result = await this.checkRateLimit(key, windowMs, maxRequests, now);

      if (result.allowed) {
        // 设置响应头
        response.header('X-RateLimit-Limit', maxRequests.toString());
        response.header('X-RateLimit-Remaining', Math.max(0, maxRequests - result.count).toString());
        response.header('X-RateLimit-Reset', Math.ceil(result.resetTime / 1000).toString());
        response.header('X-RateLimit-Window', windowMs.toString());

        return true;
      } else {
        // 超过限制，设置阻塞
        if (blockDuration > windowMs) {
          await this.redis.setex(blockKey, Math.ceil(blockDuration / 1000), '1');
        }

        const resetTimeSeconds = Math.ceil((result.resetTime - now) / 1000);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: rateLimitOptions.message || 'Too many requests',
            error: 'Too Many Requests',
            retryAfter: resetTimeSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      this.logger.error('Rate limit check failed', error);
      // Redis 故障时降级到允许请求
      return true;
    }
  }

  /**
   * 使用 Redis 实现滑动窗口速率限制
   */
  private async checkRateLimit(
    key: string,
    windowMs: number,
    maxRequests: number,
    now: number
  ): Promise<{ allowed: boolean; count: number; resetTime: number }> {
    const windowStart = now - windowMs;
    const resetTime = now + windowMs;

    // 使用 Redis 管道提高性能
    const pipeline = this.redis.pipeline();

    // 移除过期的记录
    pipeline.zremrangebyscore(key, 0, windowStart);

    // 添加当前请求
    pipeline.zadd(key, now, `${now}-${Math.random()}`);

    // 计算当前窗口内的请求数
    pipeline.zcard(key);

    // 设置过期时间
    pipeline.expire(key, Math.ceil(windowMs / 1000));

    const results = await pipeline.exec();
    const count = results?.[2]?.[1] as number || 0;

    return {
      allowed: count <= maxRequests,
      count,
      resetTime,
    };
  }

  /**
   * 默认key生成器：基于IP地址和路由
   */
  private getDefaultKey(request: FastifyRequest): string {
    const ip = this.getClientIP(request);
    const route = request.routerPath || request.url;
    return `rate_limit:${ip}:${route}`;
  }

  /**
   * 获取客户端IP地址（适配 Fastify）
   */
  private getClientIP(request: FastifyRequest): string {
    const xff = request.headers['x-forwarded-for'] as string | undefined;
    return (
      xff?.split(',')[0]?.trim() ||
      (request.headers['x-real-ip'] as string | undefined) ||
      request.ip ||
      'unknown'
    );
  }
  /**
   * 获取统计信息
   */
  async getStats(): Promise<{
    totalKeys: number;
    blockedKeys: number;
  }> {
    try {
      const keys = await this.redis.keys('rate_limit:*');
      const blockedKeys = await this.redis.keys('rate_limit:*:blocked');

      return {
        totalKeys: keys.length,
        blockedKeys: blockedKeys.length,
      };
    } catch (error) {
      this.logger.error('Failed to get rate limit stats', error);
      return { totalKeys: 0, blockedKeys: 0 };
    }
  }

  /**
   * 清理指定key的速率限制记录
   */
  async clearRateLimit(key: string): Promise<void> {
    try {
      await this.redis.del(key, `${key}:blocked`);
    } catch (error) {
      this.logger.error(`Failed to clear rate limit for key: ${key}`, error);
    }
  }
}

/**
 * 预定义的速率限制配置
 */
export const RateLimitPresets = {
  // 登录限制：15分钟5次，超过后阻塞15分钟
  LOGIN: {
    windowMs: 15 * 60 * 1000,
    max: 5,
    blockDuration: 15 * 60 * 1000,
    message: '登录尝试过于频繁，请稍后再试',
    keyGenerator: (req: FastifyRequest) => {
      const ip = req.headers['x-forwarded-for'] || req.ip || 'unknown';
      return `rate_limit:login:${ip}`;
    },
  },

  // 注册限制：每小时3次，超过后阻塞1小时
  REGISTER: {
    windowMs: 60 * 60 * 1000,
    max: 3,
    blockDuration: 60 * 60 * 1000,
    message: '注册尝试过于频繁，请稍后再试',
  },

  // 密码重置：每小时2次，超过后阻塞2小时
  PASSWORD_RESET: {
    windowMs: 60 * 60 * 1000,
    max: 2,
    blockDuration: 2 * 60 * 60 * 1000,
    message: '密码重置请求过于频繁，请稍后再试',
  },

  // API调用：每分钟100次
  API_CALL: {
    windowMs: 60 * 1000,
    max: 100,
    message: 'API调用频率过高，请稍后再试',
  },

  // 支付相关：每分钟10次，超过后阻塞5分钟
  PAYMENT: {
    windowMs: 60 * 1000,
    max: 10,
    blockDuration: 5 * 60 * 1000,
    message: '支付请求过于频繁，请稍后再试',
    keyGenerator: (req: FastifyRequest) => {
      const userId = (req as any).user?.id;
      const ip = req.headers['x-forwarded-for'] || req.ip || 'unknown';
      return userId ? `rate_limit:payment:user:${userId}` : `rate_limit:payment:ip:${ip}`;
    },
  },

  // 支付回调：每分钟50次（网关回调频率较高）
  PAYMENT_CALLBACK: {
    windowMs: 60 * 1000,
    max: 50,
    message: '支付回调频率过高',
    keyGenerator: (req: FastifyRequest) => {
      const ip = req.headers['x-forwarded-for'] || req.ip || 'unknown';
      return `rate_limit:callback:${ip}`;
    },
  },

  // OIDC 相关：每分钟20次
  OIDC: {
    windowMs: 60 * 1000,
    max: 20,
    message: 'OIDC请求过于频繁，请稍后再试',
  },
} as const;
