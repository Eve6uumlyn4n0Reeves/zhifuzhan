# 身份认证与授权服务 (Auth Service)

## 功能职责

负责用户身份认证、授权管理、会话维护和权限控制，基于Keycloak提供企业级身份管理能力。

## 技术架构

### 核心组件
- **Keycloak Server**: OIDC/OAuth2身份提供者
- **Auth Middleware**: NestJS认证中间件
- **Session Manager**: 会话管理与令牌刷新
- **Permission Guard**: 权限检查与RBAC/ABAC

### 认证流程
```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as API
    participant K as Keycloak
    
    U->>F: 点击登录
    F->>A: GET /auth/config
    A->>F: 返回OIDC配置
    F->>K: 重定向到授权端点(PKCE)
    K->>U: 显示登录页面
    U->>K: 输入凭据
    K->>F: 重定向回调(code)
    F->>A: POST /auth/callback {code, state}
    A->>K: 交换访问令牌
    K->>A: 返回tokens
    A->>F: 设置HttpOnly cookie
    F->>U: 登录成功
```

## API接口设计

### 认证端点
```typescript
// 获取OIDC配置
GET /api/v1/auth/config
Response: {
  issuer: string;
  clientId: string;
  redirectUri: string;
  scopes: string[];
}

// 处理OIDC回调
POST /api/v1/auth/callback
Body: {
  code: string;
  state: string;
  codeVerifier: string;
}

// 获取当前用户信息
GET /api/v1/auth/me
Headers: { Cookie: "session=..." }
Response: {
  id: string;
  username: string;
  email: string;
  roles: string[];
  permissions: string[];
}

// 刷新令牌
POST /api/v1/auth/refresh
Response: { expiresIn: number }

// 登出
POST /api/v1/auth/logout
```

## 数据模型

### 用户表
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    keycloak_id VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(50) UNIQUE,
    email VARCHAR(255),
    email_verified BOOLEAN DEFAULT FALSE,
    avatar_url TEXT,
    locale VARCHAR(10) DEFAULT 'zh-CN',
    timezone VARCHAR(50) DEFAULT 'Asia/Shanghai',
    status VARCHAR(20) DEFAULT 'active',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_keycloak_id ON users(keycloak_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_status ON users(status);
```

### 身份关联表
```sql
CREATE TABLE identity_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL, -- discord, email, telegram
    provider_account_id VARCHAR(255) NOT NULL,
    provider_data JSONB DEFAULT '{}',
    is_primary BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(provider, provider_account_id)
);

CREATE INDEX idx_identity_provider ON identity_accounts(provider, provider_account_id);
CREATE INDEX idx_identity_user ON identity_accounts(user_id);
```

## 配置参数

### 环境变量
```bash
# Keycloak配置
KEYCLOAK_URL=https://auth.yourdomain.com
KEYCLOAK_REALM=payment-platform
KEYCLOAK_CLIENT_ID=payment-api
KEYCLOAK_CLIENT_SECRET=your-client-secret

# 会话配置
SESSION_SECRET=your-session-secret
SESSION_TIMEOUT=3600
REFRESH_TOKEN_TIMEOUT=86400

# 安全配置
CSRF_SECRET=your-csrf-secret
CORS_ORIGINS=https://yourdomain.com
ADMIN_REQUIRED_MFA=true
```

### Keycloak Realm配置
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
  "failureFactor": 30
}
```

## 实现细节

### NestJS认证中间件
```typescript
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly keycloakService: KeycloakService,
    private readonly userService: UserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    
    // 从cookie或Authorization header获取token
    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('No token provided');
    }

    try {
      // 验证token
      const payload = await this.keycloakService.verifyToken(token);
      
      // 获取或创建用户
      const user = await this.userService.findOrCreateByKeycloakId(
        payload.sub,
        payload
      );
      
      request.user = user;
      return true;
    } catch (error) {
      throw new UnauthorizedException('Invalid token');
    }
  }

  private extractToken(request: any): string | null {
    // 优先从cookie获取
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

### 权限检查装饰器
```typescript
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      'roles',
      [context.getHandler(), context.getClass()]
    );
    
    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    return requiredRoles.some(role => user.roles?.includes(role));
  }
}

// 使用示例
@Roles('admin', 'super_admin')
@UseGuards(AuthGuard, RolesGuard)
@Get('/admin/users')
async getUsers() {
  // 只有admin或super_admin可以访问
}
```

## 安全配置

### CSRF保护
```typescript
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  use(req: any, res: any, next: () => void) {
    // 对非幂等操作启用CSRF检查
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
      const token = req.headers['x-csrf-token'] || req.body._csrf;
      const sessionToken = req.session?.csrfToken;
      
      if (!token || token !== sessionToken) {
        throw new ForbiddenException('Invalid CSRF token');
      }
    }
    next();
  }
}
```

### 会话安全
```typescript
// session配置
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: parseInt(process.env.SESSION_TIMEOUT) * 1000,
    sameSite: 'strict'
  },
  store: new RedisStore({
    client: redisClient,
    prefix: 'sess:'
  })
}));
```

## 部署配置

### Docker配置
```dockerfile
# Keycloak服务
FROM quay.io/keycloak/keycloak:22
ENV KEYCLOAK_ADMIN=admin
ENV KEYCLOAK_ADMIN_PASSWORD=${KEYCLOAK_ADMIN_PASSWORD}
ENV KC_DB=postgres
ENV KC_DB_URL=jdbc:postgresql://db:5432/keycloak
ENV KC_HOSTNAME=auth.yourdomain.com
COPY realm-export.json /opt/keycloak/data/import/
CMD ["start", "--optimized", "--import-realm"]
```

### Nginx配置
```nginx
# 认证服务代理
location /auth/ {
    proxy_pass http://keycloak:8080/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    # 认证相关的特殊配置
    proxy_buffer_size 128k;
    proxy_buffers 4 256k;
    proxy_busy_buffers_size 256k;
}
```

## 测试策略

### 单元测试
```typescript
describe('AuthService', () => {
  let service: AuthService;
  let keycloakService: jest.Mocked<KeycloakService>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: KeycloakService,
          useValue: createMockKeycloakService(),
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    keycloakService = module.get(KeycloakService);
  });

  it('should verify valid token', async () => {
    const mockPayload = { sub: 'user-123', email: 'test@example.com' };
    keycloakService.verifyToken.mockResolvedValue(mockPayload);

    const result = await service.verifyToken('valid-token');
    expect(result).toEqual(mockPayload);
  });

  it('should throw on invalid token', async () => {
    keycloakService.verifyToken.mockRejectedValue(new Error('Invalid token'));

    await expect(service.verifyToken('invalid-token'))
      .rejects.toThrow('Invalid token');
  });
});
```

### 集成测试
```typescript
describe('Auth API (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/auth/me (GET) should return user info', () => {
    return request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', 'session=valid-session-token')
      .expect(200)
      .expect((res) => {
        expect(res.body.data).toHaveProperty('id');
        expect(res.body.data).toHaveProperty('email');
      });
  });
});
```

## 故障排查

### 常见问题
1. **Token验证失败**
   - 检查Keycloak连接状态
   - 验证client配置
   - 检查token过期时间

2. **CORS错误**
   - 确认CORS_ORIGINS配置
   - 检查preflight请求处理

3. **会话丢失**
   - 检查Redis连接
   - 验证cookie配置
   - 检查session store

### 监控指标
- 认证成功/失败率
- Token验证延迟
- 会话创建/销毁数量
- Keycloak连接状态
