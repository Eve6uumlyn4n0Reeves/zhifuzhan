# 安全架构（Security Architecture）

## 安全目标与原则

实现"默认安全"的生产基线，采用纵深防御策略，覆盖身份认证、应用安全、数据保护、网络边界、运维安全与合规治理。

### 安全原则
- **最小权限原则**: 用户和服务仅获得完成任务所需的最小权限
- **零信任架构**: 不信任网络内部任何实体，所有访问都需验证
- **纵深防御**: 多层安全控制，单点失效不影响整体安全
- **安全左移**: 在开发阶段集成安全检查和测试
- **持续监控**: 实时监控安全事件和异常行为

## 1. 身份认证与授权

### 1.1 OIDC认证流程
```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as API
    participant K as Keycloak
    
    U->>F: 访问受保护资源
    F->>F: 检查本地会话
    F->>A: GET /auth/config
    A->>F: 返回OIDC配置
    
    Note over F: 生成PKCE参数
    F->>F: code_verifier = random(128)
    F->>F: code_challenge = SHA256(code_verifier)
    F->>F: state = random(32)
    F->>F: nonce = random(32)
    
    F->>K: 重定向到授权端点
    K->>U: 显示登录页面
    U->>K: 输入凭据
    K->>K: 验证用户身份
    K->>F: 重定向回调 (?code=...&state=...)
    
    F->>F: 验证state参数
    F->>A: POST /auth/callback
    A->>K: 交换访问令牌
    K->>A: 返回tokens
    A->>A: 验证ID Token (nonce, aud, iss)
    A->>A: 创建用户会话
    A->>F: 设置HttpOnly Cookie
    F->>U: 登录成功，重定向到目标页面
```

### 1.2 Keycloak配置
```json
{
  "realm": "payment-platform",
  "enabled": true,
  "sslRequired": "external",
  "registrationAllowed": false,
  "loginWithEmailAllowed": true,
  "duplicateEmailsAllowed": false,
  "resetPasswordAllowed": true,
  "editUsernameAllowed": false,
  "bruteForceProtected": true,
  "permanentLockout": false,
  "maxFailureWaitSeconds": 900,
  "minimumQuickLoginWaitSeconds": 60,
  "waitIncrementSeconds": 60,
  "quickLoginCheckMilliSeconds": 1000,
  "maxDeltaTimeSeconds": 43200,
  "failureFactor": 30,
  "passwordPolicy": "length(12) and digits(2) and lowerCase(2) and upperCase(2) and specialChars(2) and notUsername",
  "otpPolicyType": "totp",
  "otpPolicyAlgorithm": "HmacSHA256",
  "otpPolicyDigits": 6,
  "otpPolicyLookAheadWindow": 1,
  "otpPolicyPeriod": 30
}
```

### 1.3 会话管理实现
```typescript
// 会话配置
export const sessionConfig = {
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true, // 每次请求重置过期时间
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 30 * 60 * 1000, // 30分钟
    sameSite: 'strict' as const,
    domain: process.env.COOKIE_DOMAIN,
  },
  store: new RedisStore({
    client: redisClient,
    prefix: 'sess:',
    ttl: 30 * 60, // 30分钟
  }),
};

// JWT验证中间件
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly keycloakService: KeycloakService,
    private readonly userService: UserService,
    private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    
    // 1. 提取token
    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('No authentication token');
    }

    try {
      // 2. 验证token
      const payload = await this.keycloakService.verifyToken(token);
      
      // 3. 检查token是否在黑名单
      const isBlacklisted = await this.redis.get(`blacklist:${payload.jti}`);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token has been revoked');
      }
      
      // 4. 获取用户信息
      const user = await this.userService.findByKeycloakId(payload.sub);
      if (!user || user.status !== 'active') {
        throw new UnauthorizedException('User not found or inactive');
      }
      
      // 5. 设置请求上下文
      request.user = user;
      request.tokenPayload = payload;
      
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid authentication token');
    }
  }

  private extractToken(request: any): string | null {
    // 优先从cookie获取（与全局约定一致: session）
    if (request.cookies?.session) {
      return request.cookies.session;
    }

    // 备选从Authorization header获取
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }
    
    return null;
  }
}
```

### 1.4 权限控制
```typescript
// RBAC权限检查
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    const userRoles = user.roles || [];
    
    return requiredRoles.some(role => userRoles.includes(role));
  }
}

// 使用示例
@Controller('orders')
export class OrderController {
  @Get(':id')
  @Roles('user', 'admin')
  @UseGuards(JwtAuthGuard, RoleGuard)
  async getOrder(@Param('id') id: string, @User() user: any) {
    return this.orderService.findById(id, user);
  }
}
```

## 2. 应用安全

### 2.1 输入验证与输出编码
```typescript
// DTO验证
export class CreateOrderDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @IsOptional()
  @IsString()
  @Length(1, 500)
  notes?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]{6,20}$/)
  couponCode?: string;
}

export class OrderItemDto {
  @IsUUID()
  skuId: string;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  customization?: Record<string, any>;
}

// 全局验证管道
@Injectable()
export class ValidationPipe implements PipeTransform {
  async transform(value: any, metadata: ArgumentMetadata) {
    if (!metadata.metatype || !this.toValidate(metadata.metatype)) {
      return value;
    }

    const object = plainToClass(metadata.metatype, value);
    const errors = await validate(object, {
      whitelist: true, // 移除未定义的属性
      forbidNonWhitelisted: true, // 拒绝未定义的属性
      transform: true, // 自动类型转换
    });

    if (errors.length > 0) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: this.formatErrors(errors),
      });
    }

    return object;
  }

  private toValidate(metatype: Function): boolean {
    const types: Function[] = [String, Boolean, Number, Array, Object];
    return !types.includes(metatype);
  }

  private formatErrors(errors: ValidationError[]): any {
    return errors.map(error => ({
      property: error.property,
      value: error.value,
      constraints: error.constraints,
    }));
  }
}
```

### 2.2 CSRF保护
```typescript
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  constructor(private readonly redis: Redis) {}

  async use(req: any, res: any, next: () => void) {
    // 只对非幂等操作启用CSRF检查
    if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
      return next();
    }

    // 跳过API端点（使用Bearer token）
    if (req.headers.authorization?.startsWith('Bearer ')) {
      return next();
    }

    // 检查CSRF token
    const csrfToken = req.headers['x-csrf-token'] || req.body._csrf;
    const sessionToken = req.session?.csrfToken;

    if (!csrfToken || !sessionToken || csrfToken !== sessionToken) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    next();
  }
}

// CSRF token生成端点
@Controller('auth')
export class AuthController {
  @Get('csrf-token')
  async getCsrfToken(@Session() session: any) {
    if (!session.csrfToken) {
      session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    return { csrfToken: session.csrfToken };
  }
}
```

### 2.3 速率限制
```typescript
// 多层限流配置
@Injectable()
export class RateLimitService {
  constructor(private readonly redis: Redis) {}

  // IP级别限流
  async checkIpRateLimit(ip: string, endpoint: string): Promise<boolean> {
    const key = `rate_limit:ip:${ip}:${endpoint}`;
    const current = await this.redis.incr(key);

    if (current === 1) {
      await this.redis.expire(key, 60); // 1分钟窗口
    }

    return current <= 100; // 每分钟100次
  }

  // 用户级别限流
  async checkUserRateLimit(userId: string, endpoint: string): Promise<boolean> {
    const key = `rate_limit:user:${userId}:${endpoint}`;
    const current = await this.redis.incr(key);

    if (current === 1) {
      await this.redis.expire(key, 60);
    }

    return current <= 200; // 认证用户更高限制
  }

  // 支付相关严格限流
  async checkPaymentRateLimit(userId: string): Promise<boolean> {
    const key = `rate_limit:payment:${userId}`;
    const current = await this.redis.incr(key);

    if (current === 1) {
      await this.redis.expire(key, 300); // 5分钟窗口
    }

    return current <= 10; // 5分钟内最多10次支付请求
  }
}

// 限流装饰器
export function RateLimit(options: RateLimitOptions) {
  return applyDecorators(
    UseGuards(RateLimitGuard),
    SetMetadata('rateLimit', options),
  );
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimitService: RateLimitService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const options = this.reflector.get<RateLimitOptions>('rateLimit', context.getHandler());

    if (!options) {
      return true;
    }

    const ip = this.getClientIp(request);
    const userId = request.user?.id;
    const endpoint = `${request.method}:${request.route.path}`;

    // IP级别检查
    const ipAllowed = await this.rateLimitService.checkIpRateLimit(ip, endpoint);
    if (!ipAllowed) {
      throw new TooManyRequestsException('IP rate limit exceeded');
    }

    // 用户级别检查
    if (userId) {
      const userAllowed = await this.rateLimitService.checkUserRateLimit(userId, endpoint);
      if (!userAllowed) {
        throw new TooManyRequestsException('User rate limit exceeded');
      }
    }

    return true;
  }

  private getClientIp(request: any): string {
    return request.headers['x-forwarded-for']?.split(',')[0] ||
           request.headers['x-real-ip'] ||
           request.connection.remoteAddress ||
           request.socket.remoteAddress;
  }
}
```

### 2.4 幂等性保护
```typescript
@Injectable()
export class IdempotencyMiddleware implements NestMiddleware {
  constructor(private readonly redis: Redis) {}

  async use(req: any, res: any, next: () => void) {
    const idempotencyKey = req.headers['idempotency-key'];

    // 只对POST/PUT/PATCH启用幂等检查
    if (!['POST', 'PUT', 'PATCH'].includes(req.method) || !idempotencyKey) {
      return next();
    }

    const userId = req.user?.id || 'anonymous';
    const cacheKey = `idempotency:${userId}:${idempotencyKey}`;

    try {
      // 检查是否已存在
      const existing = await this.redis.get(cacheKey);
      if (existing) {
        const result = JSON.parse(existing);
        if (result.status === 'processing') {
          throw new ConflictException('Request is being processed');
        }
        return res.status(result.statusCode).json(result.data);
      }

      // 设置处理中状态
      await this.redis.setex(cacheKey, 3600, JSON.stringify({
        status: 'processing',
        timestamp: Date.now()
      }));

      // 拦截响应
      const originalSend = res.send;
      res.send = async (data: any) => {
        try {
          // 保存结果
          await this.redis.setex(cacheKey, 3600, JSON.stringify({
            status: 'completed',
            statusCode: res.statusCode,
            data: typeof data === 'string' ? JSON.parse(data) : data,
            timestamp: Date.now()
          }));
        } catch (error) {
          // 清理失败的幂等键
          await this.redis.del(cacheKey);
        }

        return originalSend.call(res, data);
      };

      next();
    } catch (error) {
      // 清理失败的幂等键
      await this.redis.del(cacheKey);
      throw error;
    }
  }
}
```

## 3. 数据安全

### 3.1 敏感数据加密
```typescript
@Injectable()
export class CryptoService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyDerivationSalt = process.env.ENCRYPTION_SALT;

  constructor() {
    if (!process.env.ENCRYPTION_KEY || !this.keyDerivationSalt) {
      throw new Error('Encryption configuration missing');
    }
  }

  // 加密敏感数据
  encrypt(plaintext: string): EncryptedData {
    const iv = crypto.randomBytes(16);
    const salt = crypto.randomBytes(32);

    // 使用PBKDF2派生密钥
    const key = crypto.pbkdf2Sync(
      process.env.ENCRYPTION_KEY,
      salt,
      100000, // 迭代次数
      32,     // 密钥长度
      'sha256'
    );

    const cipher = crypto.createCipheriv(this.algorithm, key, iv);
    cipher.setAAD(Buffer.from('payment-platform'));

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      salt: salt.toString('hex'),
      authTag: authTag.toString('hex'),
    };
  }

  // 解密敏感数据
  decrypt(encryptedData: EncryptedData): string {
    const { encrypted, iv, salt, authTag } = encryptedData;

    const key = crypto.pbkdf2Sync(
      process.env.ENCRYPTION_KEY,
      Buffer.from(salt, 'hex'),
      100000,
      32,
      'sha256'
    );

    const decipher = crypto.createDecipheriv(this.algorithm, key, Buffer.from(iv, 'hex'));
    decipher.setAAD(Buffer.from('payment-platform'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  // 哈希密码或兑换码
  hash(data: string, salt?: string): HashedData {
    const actualSalt = salt || crypto.randomBytes(32).toString('hex');
    const pepper = process.env.HASH_PEPPER || '';

    const hash = crypto.pbkdf2Sync(
      data + pepper,
      actualSalt,
      100000,
      64,
      'sha256'
    ).toString('hex');

    return { hash, salt: actualSalt };
  }

  // 验证哈希
  verifyHash(data: string, hashedData: HashedData): boolean {
    const { hash: expectedHash } = this.hash(data, hashedData.salt);
    return crypto.timingSafeEqual(
      Buffer.from(expectedHash, 'hex'),
      Buffer.from(hashedData.hash, 'hex')
    );
  }
}
```

### 3.2 日志脱敏
```typescript
@Injectable()
export class LogSanitizer {
  private readonly sensitiveFields = [
    'password', 'token', 'secret', 'key', 'authorization',
    'credit_card', 'ssn', 'phone', 'email', 'address'
  ];

  private readonly patterns = {
    email: /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    phone: /(\+?1?[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g,
    ip: /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})/g,
    creditCard: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
  };

  sanitize(data: any): any {
    if (typeof data === 'string') {
      return this.sanitizeString(data);
    }

    if (Array.isArray(data)) {
      return data.map(item => this.sanitize(item));
    }

    if (data && typeof data === 'object') {
      const sanitized: any = {};
      for (const [key, value] of Object.entries(data)) {
        if (this.isSensitiveField(key)) {
          sanitized[key] = '[REDACTED]';
        } else {
          sanitized[key] = this.sanitize(value);
        }
      }
      return sanitized;
    }

    return data;
  }

  private sanitizeString(str: string): string {
    let sanitized = str;

    // 脱敏邮箱
    sanitized = sanitized.replace(this.patterns.email, (match, user, domain) => {
      const maskedUser = user.length > 2
        ? user.substring(0, 2) + '*'.repeat(user.length - 2)
        : user;
      return `${maskedUser}@${domain}`;
    });

    // 脱敏IP地址
    sanitized = sanitized.replace(this.patterns.ip, (match, a, b, c, d) => {
      return `${a}.${b}.${c}.***`;
    });

    // 脱敏手机号
    sanitized = sanitized.replace(this.patterns.phone, (match, prefix, area, exchange, number) => {
      return `${prefix || ''}(${area}) ${exchange}-****`;
    });

    // 脱敏信用卡号
    sanitized = sanitized.replace(this.patterns.creditCard, (match) => {
      return `****-****-****-${match.slice(-4)}`;
    });

    return sanitized;
  }

  private isSensitiveField(fieldName: string): boolean {
    const lowerField = fieldName.toLowerCase();
    return this.sensitiveFields.some(sensitive =>
      lowerField.includes(sensitive)
    );
  }
}

// 日志拦截器
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(
    private readonly logger: Logger,
    private readonly sanitizer: LogSanitizer,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, headers, body, user } = request;
    const startTime = Date.now();

    // 记录请求日志
    this.logger.log({
      type: 'request',
      method,
      url,
      userId: user?.id,
      userAgent: headers['user-agent'],
      ip: this.getClientIp(request),
      body: this.sanitizer.sanitize(body),
      timestamp: new Date().toISOString(),
    });

    return next.handle().pipe(
      tap((data) => {
        const duration = Date.now() - startTime;

        // 记录响应日志
        this.logger.log({
          type: 'response',
          method,
          url,
          userId: user?.id,
          statusCode: context.switchToHttp().getResponse().statusCode,
          duration,
          responseSize: JSON.stringify(data).length,
          timestamp: new Date().toISOString(),
        });
      }),
      catchError((error) => {
        const duration = Date.now() - startTime;

        // 记录错误日志
        this.logger.error({
          type: 'error',
          method,
          url,
          userId: user?.id,
          error: {
            message: error.message,
            stack: error.stack,
            name: error.name,
          },
          duration,
          timestamp: new Date().toISOString(),
        });

        throw error;
      }),
    );
  }

  private getClientIp(request: any): string {
    return request.headers['x-forwarded-for']?.split(',')[0] ||
           request.headers['x-real-ip'] ||
           request.connection.remoteAddress ||
           request.socket.remoteAddress;
  }
}
```

## 4. 网络与边界安全

### 4.1 Nginx安全配置
```nginx
# /etc/nginx/nginx.conf
http {
    # 安全头配置
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "same-origin" always;

    # HSTS配置
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    # CSP配置（生产环境）
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'nonce-$request_id'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none';" always;

    # 限流配置
    limit_req_zone $binary_remote_addr zone=api:10m rate=100r/m;
    limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;
    limit_req_zone $binary_remote_addr zone=payment:10m rate=10r/m;

    # 连接限制
    limit_conn_zone $binary_remote_addr zone=conn_limit_per_ip:10m;

    # 隐藏服务器信息
    server_tokens off;

    # 请求大小限制
    client_max_body_size 10M;
    client_body_buffer_size 128k;
    client_header_buffer_size 1k;
    large_client_header_buffers 4 4k;

    # 超时配置
    client_body_timeout 12;
    client_header_timeout 12;
    keepalive_timeout 15;
    send_timeout 10;

    # 日志格式
    log_format security '$remote_addr - $remote_user [$time_local] '
                       '"$request" $status $bytes_sent '
                       '"$http_referer" "$http_user_agent" '
                       '$request_time $upstream_response_time';

    access_log /var/log/nginx/access.log security;
    error_log /var/log/nginx/error.log warn;
}
```

### 4.2 Cloudflare WAF规则
```yaml
# Cloudflare WAF配置
waf_rules:
  # 地理位置限制
  - name: "Block High Risk Countries"
    expression: '(ip.geoip.country in {"CN" "RU" "KP"})'
    action: "block"
    enabled: true

  # 恶意爬虫防护
  - name: "Block Bad Bots"
    expression: '(cf.bot_management.score lt 30)'
    action: "challenge"
    enabled: true

  # API速率限制
  - name: "API Rate Limiting"
    expression: '(http.request.uri.path matches "^/api/")'
    action: "rate_limit"
    rate_limit:
      threshold: 1000
      period: 60
      action: "block"
      duration: 300

  # 支付端点保护
  - name: "Payment Endpoint Protection"
    expression: '(http.request.uri.path matches "^/api/v1/payments/")'
    action: "rate_limit"
    rate_limit:
      threshold: 100
      period: 60
      action: "challenge"
      duration: 600

  # 管理后台保护
  - name: "Admin Panel Protection"
    expression: '(http.request.uri.path matches "^/admin")'
    action: "allow"
    ip_whitelist:
      - "YOUR_OFFICE_IP/32"
      - "YOUR_VPN_IP/32"

# DDoS防护配置
ddos_protection:
  sensitivity: "high"
  http_ddos_attack_protection: true
  layer_7_ddos_defense: true
  adaptive_ddos_protection: true
```

### 4.3 容器安全配置
```dockerfile
# 安全的Dockerfile示例
FROM node:20-alpine AS builder

# 创建非root用户
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nextjs -u 1001

# 设置工作目录
WORKDIR /app

# 复制依赖文件
COPY package*.json ./
COPY --chown=nextjs:nodejs . .

# 安装依赖并构建
RUN npm ci --only=production && npm cache clean --force
RUN npm run build

# 生产镜像
FROM node:20-alpine AS runner

# 安全配置
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nextjs -u 1001

# 安装安全更新
RUN apk update && apk upgrade && apk add --no-cache dumb-init

# 设置工作目录
WORKDIR /app

# 复制构建产物
COPY --from=builder --chown=nextjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json

# 切换到非root用户
USER nextjs

# 暴露端口
EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# 使用dumb-init作为PID 1
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main.js"]
```

## 5. 合规与治理

### 5.1 数据分类与保护
```typescript
// 数据分类枚举
export enum DataClassification {
  PUBLIC = 'public',           // 公开数据
  INTERNAL = 'internal',       // 内部数据
  CONFIDENTIAL = 'confidential', // 机密数据
  RESTRICTED = 'restricted',   // 限制数据
}

// 数据保护策略
export interface DataProtectionPolicy {
  classification: DataClassification;
  encryptionRequired: boolean;
  retentionPeriod: number; // 天数
  accessControl: string[];
  auditRequired: boolean;
  anonymizationRequired: boolean;
}

// 数据分类服务
@Injectable()
export class DataClassificationService {
  private readonly policies = new Map<DataClassification, DataProtectionPolicy>([
    [DataClassification.PUBLIC, {
      classification: DataClassification.PUBLIC,
      encryptionRequired: false,
      retentionPeriod: 365 * 7, // 7年
      accessControl: ['*'],
      auditRequired: false,
      anonymizationRequired: false,
    }],
    [DataClassification.INTERNAL, {
      classification: DataClassification.INTERNAL,
      encryptionRequired: true,
      retentionPeriod: 365 * 3, // 3年
      accessControl: ['employee'],
      auditRequired: true,
      anonymizationRequired: false,
    }],
    [DataClassification.CONFIDENTIAL, {
      classification: DataClassification.CONFIDENTIAL,
      encryptionRequired: true,
      retentionPeriod: 365 * 5, // 5年
      accessControl: ['admin', 'super_admin'],
      auditRequired: true,
      anonymizationRequired: true,
    }],
    [DataClassification.RESTRICTED, {
      classification: DataClassification.RESTRICTED,
      encryptionRequired: true,
      retentionPeriod: 365 * 10, // 10年
      accessControl: ['super_admin'],
      auditRequired: true,
      anonymizationRequired: true,
    }],
  ]);

  getPolicy(classification: DataClassification): DataProtectionPolicy {
    return this.policies.get(classification);
  }

  shouldEncrypt(classification: DataClassification): boolean {
    return this.getPolicy(classification)?.encryptionRequired || false;
  }

  shouldAudit(classification: DataClassification): boolean {
    return this.getPolicy(classification)?.auditRequired || false;
  }

  getRetentionPeriod(classification: DataClassification): number {
    return this.getPolicy(classification)?.retentionPeriod || 365;
  }
}
```

### 5.2 GDPR合规实现
```typescript
@Injectable()
export class GdprComplianceService {
  constructor(
    private readonly userService: UserService,
    private readonly auditService: AuditService,
    private readonly cryptoService: CryptoService,
  ) {}

  // 数据导出（GDPR Article 20）
  async exportUserData(userId: string): Promise<UserDataExport> {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 收集所有用户相关数据
    const userData = {
      profile: await this.getUserProfile(userId),
      orders: await this.getUserOrders(userId),
      payments: await this.getUserPayments(userId),
      tickets: await this.getUserTickets(userId),
      auditLogs: await this.getUserAuditLogs(userId),
    };

    // 记录导出操作
    await this.auditService.log({
      action: 'data_export',
      userId,
      details: { exportedAt: new Date() },
    });

    return {
      userId,
      exportedAt: new Date(),
      data: userData,
      format: 'json',
    };
  }

  // 数据删除（GDPR Article 17）
  async deleteUserData(userId: string, reason: string): Promise<void> {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 检查是否有法律义务保留数据
    const hasLegalHold = await this.checkLegalHold(userId);
    if (hasLegalHold) {
      throw new ConflictException('Cannot delete data due to legal hold');
    }

    // 执行数据删除
    await this.performDataDeletion(userId);

    // 记录删除操作
    await this.auditService.log({
      action: 'data_deletion',
      userId,
      details: { reason, deletedAt: new Date() },
    });
  }

  // 数据匿名化
  async anonymizeUserData(userId: string): Promise<void> {
    const user = await this.userService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 生成匿名ID
    const anonymousId = `anon_${crypto.randomBytes(16).toString('hex')}`;

    // 匿名化个人信息
    await this.userService.update(userId, {
      username: anonymousId,
      email: `${anonymousId}@anonymized.local`,
      phone: null,
      firstName: 'Anonymous',
      lastName: 'User',
      avatar: null,
      isAnonymized: true,
    });

    // 记录匿名化操作
    await this.auditService.log({
      action: 'data_anonymization',
      userId,
      details: { anonymousId, anonymizedAt: new Date() },
    });
  }

  private async checkLegalHold(userId: string): Promise<boolean> {
    // 检查是否有未完成的法律程序
    const pendingLegalCases = await this.getLegalCases(userId);
    const hasActiveCases = pendingLegalCases.some(case => case.status === 'active');

    // 检查财务记录保留要求
    const hasRecentTransactions = await this.hasRecentFinancialActivity(userId);

    return hasActiveCases || hasRecentTransactions;
  }

  private async performDataDeletion(userId: string): Promise<void> {
    // 软删除用户记录
    await this.userService.softDelete(userId);

    // 删除或匿名化关联数据
    await this.anonymizeOrderData(userId);
    await this.deletePersonalFiles(userId);
    await this.cleanupSessions(userId);
  }
}
```

## 6. 安全清单与检查

### 6.1 上线前安全检查清单
```yaml
security_checklist:
  authentication:
    - [ ] Keycloak配置完成并启用MFA
    - [ ] OIDC流程测试通过（包括PKCE）
    - [ ] 会话管理配置正确（HttpOnly, Secure, SameSite）
    - [ ] Token黑名单机制工作正常
    - [ ] 密码策略符合安全要求

  authorization:
    - [ ] RBAC权限配置正确
    - [ ] 资源级权限检查生效
    - [ ] 管理后台访问限制（IP白名单+MFA）
    - [ ] API端点权限验证完整

  application_security:
    - [ ] 输入验证覆盖所有端点
    - [ ] CSRF保护启用并测试
    - [ ] 速率限制配置生效
    - [ ] 幂等性保护工作正常
    - [ ] 文件上传安全检查

  data_protection:
    - [ ] 敏感数据加密存储
    - [ ] 日志脱敏配置正确
    - [ ] 数据库访问权限最小化
    - [ ] 备份数据加密
    - [ ] 密钥管理流程建立

  network_security:
    - [ ] HTTPS强制启用（HSTS）
    - [ ] 安全头配置完整
    - [ ] WAF规则配置并测试
    - [ ] DDoS防护启用
    - [ ] 网络分段正确配置

  monitoring:
    - [ ] 安全事件监控配置
    - [ ] 异常行为检测启用
    - [ ] 审计日志完整记录
    - [ ] 告警机制工作正常
    - [ ] 事件响应流程建立

  compliance:
    - [ ] 数据分类策略实施
    - [ ] GDPR合规功能测试
    - [ ] 数据保留策略配置
    - [ ] 隐私政策更新
    - [ ] 合规审计准备完成

  vulnerability_management:
    - [ ] 依赖漏洞扫描通过
    - [ ] 容器镜像安全扫描
    - [ ] 代码安全扫描完成
    - [ ] 渗透测试执行
    - [ ] 安全评估报告完成
```

### 6.2 定期安全检查
```bash
#!/bin/bash
# security-check.sh - 定期安全检查脚本

echo "=== 支付平台安全检查 ==="
echo "检查时间: $(date)"

# 1. 检查SSL证书有效期
echo "1. 检查SSL证书..."
openssl s_client -connect yourdomain.com:443 -servername yourdomain.com 2>/dev/null | \
openssl x509 -noout -dates

# 2. 检查依赖漏洞
echo "2. 检查依赖漏洞..."
npm audit --audit-level=high

# 3. 检查容器镜像漏洞
echo "3. 检查容器镜像..."
trivy image payment-platform:latest

# 4. 检查配置安全
echo "4. 检查配置安全..."
# 检查环境变量是否包含敏感信息
env | grep -E "(PASSWORD|SECRET|KEY)" | wc -l

# 5. 检查日志异常
echo "5. 检查安全日志..."
tail -n 1000 /var/log/security.log | grep -E "(FAILED|ERROR|ATTACK)" | tail -10

# 6. 检查网络连接
echo "6. 检查异常网络连接..."
netstat -an | grep ESTABLISHED | grep -v -E "(127.0.0.1|::1)" | head -10

echo "=== 安全检查完成 ==="
```

### 6.3 安全事件响应流程
```yaml
incident_response:
  severity_levels:
    critical:
      description: "系统完全不可用或数据泄露"
      response_time: "15分钟"
      escalation: "立即通知CTO和安全团队"

    high:
      description: "核心功能受影响或安全漏洞"
      response_time: "1小时"
      escalation: "通知技术负责人"

    medium:
      description: "部分功能异常或性能问题"
      response_time: "4小时"
      escalation: "通知开发团队"

    low:
      description: "轻微问题或潜在风险"
      response_time: "24小时"
      escalation: "记录并跟踪"

  response_steps:
    1_detection:
      - "确认安全事件"
      - "评估影响范围"
      - "确定严重级别"

    2_containment:
      - "隔离受影响系统"
      - "阻止攻击传播"
      - "保护关键资产"

    3_investigation:
      - "收集证据"
      - "分析攻击向量"
      - "确定根本原因"

    4_remediation:
      - "修复安全漏洞"
      - "恢复系统功能"
      - "验证修复效果"

    5_recovery:
      - "恢复正常运营"
      - "监控系统状态"
      - "更新安全措施"

    6_lessons_learned:
      - "编写事件报告"
      - "更新安全策略"
      - "改进防护措施"

  communication_plan:
    internal:
      - "技术团队实时更新"
      - "管理层定期汇报"
      - "相关部门及时通知"

    external:
      - "客户透明沟通"
      - "监管机构报告"
      - "媒体关系管理"
```
