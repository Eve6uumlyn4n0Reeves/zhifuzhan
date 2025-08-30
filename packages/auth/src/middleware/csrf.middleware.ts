import { Injectable, NestMiddleware, ForbiddenException, Logger } from '@nestjs/common';
import { FastifyRequest, FastifyReply } from 'fastify';
import * as crypto from 'crypto';

export interface CSRFRequest extends FastifyRequest {
  csrfToken?: string;
  session?: {
    csrfSecret?: string;
  };
}

export interface CSRFOptions {
  secret?: string;
  tokenLength?: number;
  cookieName?: string;
  headerName?: string;
  skipMethods?: string[];
  skipRoutes?: string[];
  skipIfBearer?: boolean;
}

@Injectable()
export class CSRFMiddleware implements NestMiddleware {
  private readonly logger = new Logger(CSRFMiddleware.name);
  private readonly tokenName = 'x-csrf-token';
  private readonly cookieName = '_csrf';
  private readonly sessionKey = 'csrfSecret';
  private readonly options: CSRFOptions;

  constructor(options: CSRFOptions = {}) {
    this.options = {
      secret: options.secret || process.env.CSRF_SECRET || 'default-csrf-secret-change-in-production',
      tokenLength: options.tokenLength || 32,
      cookieName: options.cookieName || '_csrf',
      headerName: options.headerName || 'x-csrf-token',
      skipMethods: options.skipMethods || ['GET', 'HEAD', 'OPTIONS'],
      skipRoutes: options.skipRoutes || ['/auth/callback', '/webhooks/', '/health', '/metrics'],
      skipIfBearer: options.skipIfBearer ?? true,
    };
  }

  use(req: CSRFRequest, res: FastifyReply, next: () => void) {
    // 跳过安全方法
    if (this.options.skipMethods!.includes(req.method)) {
      return next();
    }

    // 跳过携带Bearer token的请求（API调用）
    if (this.options.skipIfBearer) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        return next();
      }
    }

    // 跳过特定路径
    const skipPaths = this.options.skipRoutes!;
    if (skipPaths.some(path => req.url.startsWith(path))) {
      return next();
    }

    try {
      // 获取或生成CSRF secret
      let secret = req.session?.[this.sessionKey];
      if (!secret) {
        secret = crypto.randomBytes(32).toString('hex');
        if (req.session) {
          req.session[this.sessionKey] = secret;
        }
      }

      // 生成CSRF token并设置到cookie
      const token = this.generateToken(secret);
      res.setCookie(this.cookieName, token, {
        httpOnly: false, // 前端需要读取
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 60 * 60 * 1000, // 1小时
      });

      // 验证CSRF token（非GET请求）
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const clientToken = req.headers[this.tokenName.toLowerCase()] as string ||
                           req.body?._csrf ||
                           req.query._csrf as string;

        if (!clientToken || !this.verifyToken(clientToken, secret)) {
          throw new ForbiddenException('Invalid CSRF token');
        }
      }

      // 将token添加到请求对象
      req.csrfToken = token;
      next();
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw error;
      }
      throw new ForbiddenException('CSRF protection error');
    }
  }

  /**
   * 生成CSRF token
   */
  private generateToken(secret: string): string {
    const salt = crypto.randomBytes(8).toString('hex');
    const hash = crypto
      .createHmac('sha256', secret)
      .update(salt)
      .digest('hex');
    
    return `${salt}.${hash}`;
  }

  /**
   * 验证CSRF token
   */
  private verifyToken(token: string, secret: string): boolean {
    try {
      const [salt, hash] = token.split('.');
      if (!salt || !hash) {
        return false;
      }

      const expectedHash = crypto
        .createHmac('sha256', secret)
        .update(salt)
        .digest('hex');

      return crypto.timingSafeEqual(
        Buffer.from(hash, 'hex'),
        Buffer.from(expectedHash, 'hex')
      );
    } catch {
      return false;
    }
  }

  /**
   * 获取CSRF token（用于模板渲染）
   */
  static getToken(req: CSRFRequest): string | undefined {
    return req.csrfToken;
  }
}

/**
 * CSRF装饰器 - 跳过CSRF检查
 */
export const SkipCSRF = () => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata('skip-csrf', true, descriptor.value);
  };
};

/**
 * 检查是否跳过CSRF
 */
export function shouldSkipCSRF(handler: Function): boolean {
  return Reflect.getMetadata('skip-csrf', handler) === true;
}
