# API 设计规范与契约（API Design & Contract）

## 设计原则

### 1. 核心原则
- **RESTful设计**: 使用标准HTTP方法和状态码
- **版本化**: 统一使用 `/api/v1` 前缀，向后兼容
- **一致性**: 统一的响应格式、错误处理和命名规范
- **幂等性**: 支持 Idempotency-Key，确保重试安全
- **安全性**: 认证授权、输入验证、速率限制
- **可观测性**: 请求ID追踪、结构化日志、指标收集

### 2. URL设计规范
```
基础格式: https://api.yourdomain.com/api/v1/{resource}

示例:
GET    /api/v1/users           # 获取用户列表
POST   /api/v1/users           # 创建用户
GET    /api/v1/users/{id}      # 获取特定用户
PUT    /api/v1/users/{id}      # 更新用户
DELETE /api/v1/users/{id}      # 删除用户

嵌套资源:
GET    /api/v1/orders/{id}/items    # 获取订单明细
POST   /api/v1/orders/{id}/cancel   # 取消订单（动作）
```

### 3. HTTP方法使用
- **GET**: 查询资源，幂等，无副作用
- **POST**: 创建资源，非幂等，需要幂等键保护
- **PUT**: 完整更新资源，幂等
- **PATCH**: 部分更新资源，幂等
- **DELETE**: 删除资源，幂等

## 统一响应格式

### 成功响应
```typescript
interface ApiResponse<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
    version: string;
  };
}

// 示例
{
  "success": true,
  "data": {
    "id": "user-123",
    "username": "john_doe",
    "email": "john@example.com"
  },
  "meta": {
    "requestId": "req-abc123",
    "timestamp": "2024-01-20T10:30:00Z",
    "version": "1.0.0"
  }
}
```

### 错误响应
```typescript
interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
    field?: string;  // 字段级错误
  };
  meta: {
    requestId: string;
    timestamp: string;
    version: string;
  };
}

// 示例
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "输入数据验证失败",
    "details": {
      "email": ["邮箱格式不正确"],
      "password": ["密码长度至少8位"]
    }
  },
  "meta": {
    "requestId": "req-abc123",
    "timestamp": "2024-01-20T10:30:00Z",
    "version": "1.0.0"
  }
}
```

### 分页响应
```typescript
interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
  meta: {
    requestId: string;
    timestamp: string;
    version: string;
  };
}
```

## 认证与授权

### 1. 认证方式
```typescript
// OIDC认证流程
GET /api/v1/auth/config
Response: {
  issuer: string;
  clientId: string;
  redirectUri: string;
  scopes: string[];
}

POST /api/v1/auth/callback
Body: {
  code: string;
  state: string;
  codeVerifier: string;
}

// 会话管理
GET /api/v1/auth/me
Headers: { Cookie: "session=..." }
Response: UserProfile

POST /api/v1/auth/refresh
Response: { expiresIn: number }

POST /api/v1/auth/logout
```

### 2. 授权头格式
```bash
# Bearer Token
Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...

# API Key（管理接口）
X-API-Key: your-api-key
```

## 核心API端点

### 1. 认证服务 (/api/v1/auth)
```typescript
GET    /api/v1/auth/config          # OIDC配置
POST   /api/v1/auth/callback        # OIDC回调
GET    /api/v1/auth/me              # 当前用户信息
POST   /api/v1/auth/refresh         # 刷新令牌
POST   /api/v1/auth/logout          # 登出
GET    /api/v1/auth/csrf-token      # CSRF令牌
```

### 2. 用户管理 (/api/v1/users)
```typescript
GET    /api/v1/users                # 用户列表（管理员）
POST   /api/v1/users                # 创建用户
GET    /api/v1/users/{id}           # 用户详情
PUT    /api/v1/users/{id}           # 更新用户
DELETE /api/v1/users/{id}           # 删除用户
GET    /api/v1/users/{id}/orders    # 用户订单
```

### 3. 商品目录 (/api/v1/catalog)
```typescript
GET    /api/v1/categories           # 分类列表
GET    /api/v1/categories/{id}      # 分类详情
GET    /api/v1/products             # 商品列表
GET    /api/v1/products/{id}        # 商品详情
GET    /api/v1/products/{id}/skus   # 商品SKU列表
GET    /api/v1/skus/{id}            # SKU详情
```

### 4. 订单管理 (/api/v1/orders)
```typescript
GET    /api/v1/orders               # 订单列表
POST   /api/v1/orders               # 创建订单
GET    /api/v1/orders/{id}          # 订单详情
POST   /api/v1/orders/{id}/cancel   # 取消订单
POST   /api/v1/orders/{id}/confirm  # 确认收货
GET    /api/v1/orders/{id}/items    # 订单明细
```

### 5. 支付服务 (/api/v1/payments)
```typescript
POST   /api/v1/payments/create      # 创建支付
GET    /api/v1/payments/{id}/status # 支付状态
POST   /api/v1/payments/{id}/refund # 申请退款
POST   /api/v1/payments/ltzf/notify # 蓝兔支付回调
POST   /api/v1/payments/alipay/notify # 支付宝回调
```

### 6. 兑换码服务 (/api/v1/redemption)
```typescript
POST   /api/v1/redemption/redeem    # 兑换码核销
GET    /api/v1/redemption/history   # 兑换历史
GET    /api/v1/redemption/codes/{id} # 兑换码详情
```

### 7. 工单系统 (/api/v1/tickets)
```typescript
GET    /api/v1/tickets              # 工单列表
POST   /api/v1/tickets              # 创建工单
GET    /api/v1/tickets/{id}         # 工单详情
PUT    /api/v1/tickets/{id}         # 更新工单
GET    /api/v1/tickets/{id}/messages # 工单消息
POST   /api/v1/tickets/{id}/messages # 添加消息
```

### 8. 管理接口 (/api/v1/admin)
```typescript
# 用户管理
GET    /api/v1/admin/users          # 用户管理
PUT    /api/v1/admin/users/{id}/status # 用户状态

# 库存管理
GET    /api/v1/admin/inventory      # 库存概览
POST   /api/v1/admin/inventory/{sku}/adjust # 库存调整
POST   /api/v1/admin/inventory/reconcile # 库存对账

# 系统管理
GET    /api/v1/admin/health         # 系统健康检查
POST   /api/v1/admin/maintenance    # 维护模式
GET    /api/v1/admin/metrics        # 系统指标
```

## 错误码规范

### 标准错误码
```typescript
enum ApiErrorCode {
  // 通用错误 (1000-1999)
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  RATE_LIMITED = 'RATE_LIMITED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',

  // 业务错误 (2000-2999)
  INSUFFICIENT_INVENTORY = 'INSUFFICIENT_INVENTORY',
  ORDER_EXPIRED = 'ORDER_EXPIRED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  INVALID_COUPON = 'INVALID_COUPON',

  // 用户错误 (3000-3999)
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  EMAIL_ALREADY_EXISTS = 'EMAIL_ALREADY_EXISTS',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',

  // 系统错误 (4000-4999)
  DATABASE_ERROR = 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
}
```

## 请求/响应规范

### 1. 通用请求头
```bash
Content-Type: application/json
Accept: application/json
X-Request-ID: req-abc123          # 客户端生成的请求ID
Idempotency-Key: idem-xyz789      # 幂等键（POST/PUT/PATCH）
User-Agent: PaymentPlatform/1.0.0
```

### 2. 分页参数
```typescript
interface PaginationQuery {
  page?: number;     // 页码，从1开始，默认1
  limit?: number;    // 每页数量，默认20，最大100
  sort?: string;     // 排序字段，如 "created_at:desc"
  filter?: string;   // 过滤条件，如 "status:active"
}

// 示例
GET /api/v1/orders?page=2&limit=50&sort=created_at:desc&filter=status:paid
```

### 3. 幂等性处理
```typescript
// 幂等键格式
Idempotency-Key: {client_id}_{timestamp}_{random}

// 示例
Idempotency-Key: web_1642680600_abc123

// 幂等响应头
Idempotent-Replayed: true  # 表示这是重放的响应
```

## OpenAPI规范

### 1. 文档结构
```yaml
openapi: 3.0.3
info:
  title: Payment Platform API
  version: 1.0.0
  description: 支付平台API文档
  contact:
    name: API Support
    email: api-support@yourdomain.com
servers:
  - url: https://api.yourdomain.com/api/v1
    description: 生产环境
  - url: https://api-staging.yourdomain.com/api/v1
    description: 预发布环境
```

### 2. 安全定义
```yaml
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
    CookieAuth:
      type: apiKey
      in: cookie
      name: session
    ApiKeyAuth:
      type: apiKey
      in: header
      name: X-API-Key
```

### 3. 通用组件
```yaml
components:
  schemas:
    ApiResponse:
      type: object
      properties:
        success:
          type: boolean
        data:
          type: object
        meta:
          $ref: '#/components/schemas/ResponseMeta'

    ApiError:
      type: object
      properties:
        success:
          type: boolean
          enum: [false]
        error:
          $ref: '#/components/schemas/ErrorDetail'
        meta:
          $ref: '#/components/schemas/ResponseMeta'
```

## 契约测试

### 1. API契约验证
```typescript
// 使用Pact进行契约测试
describe('Payment API Contract', () => {
  const provider = new Pact({
    consumer: 'payment-frontend',
    provider: 'payment-api',
  });

  it('should create order successfully', async () => {
    await provider
      .given('user is authenticated')
      .uponReceiving('a request to create order')
      .withRequest({
        method: 'POST',
        path: '/api/v1/orders',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer token',
        },
        body: {
          items: [{ skuId: 'sku-123', quantity: 1 }],
        },
      })
      .willRespondWith({
        status: 201,
        headers: {
          'Content-Type': 'application/json',
        },
        body: {
          success: true,
          data: {
            id: like('order-123'),
            orderNo: like('PAY20240120001'),
            status: 'pending',
          },
        },
      });

    const response = await apiClient.orders.create({
      items: [{ skuId: 'sku-123', quantity: 1 }],
    });

    expect(response.success).toBe(true);
  });
});
```

### 2. 响应时间SLA
```yaml
# API性能要求
performance_sla:
  authentication:
    p95: 200ms
    p99: 500ms

  order_creation:
    p95: 300ms
    p99: 800ms

  payment_creation:
    p95: 500ms
    p99: 1000ms

  catalog_queries:
    p95: 100ms
    p99: 300ms
```

## 幂等性规范（Idempotency）
- 请求头：使用 `Idempotency-Key`（大小写不敏感）。建议格式：`<client>_<unix_ts>_<random>`。
- 适用范围：创建类接口（订单创建、支付创建、退款创建等）。
- 语义：
  - 首次请求：服务端创建幂等记录并处理，状态设为 processing → completed/failed。
  - 重复请求：
    - 若已完成：返回上次响应，并附带响应头 `Idempotent-Replayed: true`。
    - 若处理中：返回 409 CONFLICT，提示稍后重试。
    - 若参数不一致：返回 409 CONFLICT，提示幂等键重用冲突。
- 过期：幂等记录携带 TTL，过期后可重用相同键。

实现参考：
- apps/api/src/modules/common/decorators/idempotent.decorator.ts:1
- apps/api/src/modules/common/interceptors/idempotency.interceptor.ts:1
- packages/database/src/schema/idempotency.ts:1
