import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard, RateLimitOptions } from '../guards/rate-limit.guard';

describe('RateLimitGuard', () => {
  let guard: RateLimitGuard;
  let reflector: Reflector;
  let mockContext: ExecutionContext;
  let mockRequest: any;
  let mockResponse: any;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RateLimitGuard(reflector);

    mockRequest = {
      connection: { remoteAddress: '127.0.0.1' },
      path: '/test',
      route: { path: '/test' },
      headers: {},
    };

    mockResponse = {
      setHeader: jest.fn(),
    };

    mockContext = {
      switchToHttp: () => ({
        getRequest: () => mockRequest,
        getResponse: () => mockResponse,
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as any;
  });

  afterEach(() => {
    // 清理guard内部状态
    (guard as any).store.clear();
  });

  it('should allow requests when no rate limit is configured', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    const result = await guard.canActivate(mockContext);
    expect(result).toBe(true);
  });

  it('should allow requests within rate limit', async () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 5,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // 发送5个请求，都应该通过
    for (let i = 0; i < 5; i++) {
      const result = await guard.canActivate(mockContext);
      expect(result).toBe(true);
    }
  });

  it('should block requests exceeding rate limit', async () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 2,
      message: 'Too many requests',
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // 前两个请求应该通过
    await guard.canActivate(mockContext);
    await guard.canActivate(mockContext);

    // 第三个请求应该被阻止
    await expect(guard.canActivate(mockContext)).rejects.toThrow(HttpException);
  });

  it('should set correct response headers', async () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 5,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    await guard.canActivate(mockContext);

    expect(mockResponse.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 5);
    expect(mockResponse.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 4);
    expect(mockResponse.setHeader).toHaveBeenCalledWith('X-RateLimit-Reset', expect.any(Number));
  });

  it('should use custom key generator', async () => {
    const customKeyGenerator = jest.fn().mockReturnValue('custom-key');
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 2,
      keyGenerator: customKeyGenerator,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    await guard.canActivate(mockContext);

    expect(customKeyGenerator).toHaveBeenCalledWith(mockRequest);
  });

  it('should skip rate limiting when skipIf condition is met', async () => {
    const skipIf = jest.fn().mockReturnValue(true);
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 1,
      skipIf,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // 即使超过限制，也应该通过
    await guard.canActivate(mockContext);
    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
    expect(skipIf).toHaveBeenCalledWith(mockRequest);
  });

  it('should reset counter after window expires', async () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 100, // 100ms window
      max: 1,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // 第一个请求应该通过
    await guard.canActivate(mockContext);

    // 等待窗口过期
    await new Promise(resolve => setTimeout(resolve, 150));

    // 窗口重置后，请求应该再次通过
    const result = await guard.canActivate(mockContext);
    expect(result).toBe(true);
  });

  it('should handle different IPs separately', async () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 1,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // IP1的请求
    mockRequest.connection.remoteAddress = '127.0.0.1';
    await guard.canActivate(mockContext);

    // IP2的请求应该仍然可以通过
    mockRequest.connection.remoteAddress = '127.0.0.2';
    const result = await guard.canActivate(mockContext);
    expect(result).toBe(true);
  });

  it('should provide correct stats', () => {
    const rateLimitOptions: RateLimitOptions = {
      windowMs: 60000,
      max: 5,
    };

    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(rateLimitOptions);

    // 添加一些请求
    guard.canActivate(mockContext);

    const stats = guard.getStats();
    expect(stats.totalKeys).toBeGreaterThan(0);
    expect(stats.activeKeys).toBeGreaterThan(0);
  });
});
