# API 后端服务 (API Backend)

> 基于 NestJS + Fastify 的服务化 API 网关与业务编排层，面向外部提供稳定、可观测与安全的 REST 接口。

## 1. 职责与边界
- 对外暴露统一版本化 API（/api/v1），落实 docs/api-design.md 规范
- 聚合与编排领域服务（认证、订单、库存、支付等），不承载长事务
- 落实安全基线（认证授权、输入校验、速率限制、CSRF、CORS、日志脱敏）
- 提供可观测性端点（/admin/health, /admin/metrics, trace）
- 保持幂等性（Idempotency-Key）与请求追踪（X-Request-ID）

不做的事：
- 不直接访问三方支付网关（由 payment-service 负责）
- 不直接操作库存扣减（由 inventory-service 负责）

## 2. 技术架构
- 运行时：Node.js 20.x（.nvmrc），TypeScript >= 5.2
- 框架：NestJS 10.x（Fastify 4.x 适配）
- 配置：12-Factor，env + config map（参考 docs/config-map.md、configuration-management.md）
- 鉴权：Keycloak（参考 docs/components/auth-service.md）
- 数据：通过应用层服务访问（ORM/DAO 封装，不在控制器内写 SQL）

### 2.1 模块划分（示例）
- AppModule：应用根模块，注册全局中间件/拦截器/过滤器
- AuthModule：认证与授权（Guard、Decorator、Role/Permission）
- UsersModule：用户资源（CRUD）
- OrdersModule：订单资源（创建、取消、确认、查询）
- PaymentsModule：支付编排（创建、状态、退款、回调入口转发）
- AdminModule：健康检查、维护开关、指标端点

### 2.2 请求生命周期
```mermaid
sequenceDiagram
  participant C as Client
  participant G as API Gateway (Nginx)
  participant A as API Backend (NestJS)
  participant S as Services
  C->>G: HTTPS /api/v1/orders (X-Request-ID, Idempotency-Key)
  G->>A: 转发请求
  A->>A: 全局中间件(RequestId, Logger, RateLimit)
  A->>A: Guard(Auth, Roles) + ValidationPipe
  A->>S: 调用领域服务（订单、库存、支付）
  S-->>A: 结果 (data | error)
  A-->>C: 统一响应包裹(ApiResponse|ApiErrorResponse)
```

## 3. 统一约定（与 docs/api-design.md 对齐）
- 路由前缀：/api/v1
- 响应包裹：ApiResponse<ApiErrorResponse>
- 错误码：ApiErrorCode 枚举
- 请求头：X-Request-ID（可选，服务端兜底生成）、Idempotency-Key（对 POST/PUT/PATCH）
- 内容类型：application/json；UTF-8

控制器返回建议：
```typescript
return {
  success: true,
  data,
  meta: { requestId, timestamp: new Date().toISOString(), version: '1.0.0' }
};
```

## 4. 中间件与拦截器
- RequestIdMiddleware：注入/透传 X-Request-ID
- LoggingInterceptor：结构化日志(pino)，记录 method, path, status, ms, reqId
- TransformInterceptor：统一响应包裹
- HttpExceptionFilter：统一错误映射（ValidationError→VALIDATION_ERROR 等）
- RateLimit（Fastify 插件或网关层）：按 IP/用户/Key 分层限流

## 5. 安全基线
- 认证授权：
  - OIDC 会话或 Bearer JWT（参考 auth-service）
  - @UseGuards(AuthGuard, RolesGuard) + @Roles('admin')
- 输入校验：ValidationPipe + class-validator；禁用非白名单字段（whitelist: true, forbidNonWhitelisted: true）
- CSRF：对非幂等请求校验（后端接口配合 CSRF Token 或 SameSite=strict Cookie）
- CORS：基于环境变量允许来源列表；默认只允许受信域
- 安全头：通过 Nginx/网关设置（X-Frame-Options, X-Content-Type-Options, CSP）
- 日志脱敏：统一在 pino serializers 层屏蔽密码、密钥、卡号等

## 6. 幂等性与一致性
- 幂等键：Idempotency-Key = {client}_{ts}_{rand}
- 作用域：资源创建类接口（订单创建、支付创建等）
- 落地方式：
  1) 请求去重表（key, fingerprint, status, response_hash, ttl）
  2) 幂等冲突返回上次结果，并带头 Idempotent-Replayed: true
- 一致性：重要写操作使用事务/Outbox/Saga（参考 docs/architecture-overview.md）

## 7. 可观测性
- 日志：pino(JSON)，日志等级随环境切换；关键字段：reqId, userId, route, status, duration
- 指标：OpenTelemetry + Prometheus（请求计数、延迟分位、错误率、外部依赖）
- 追踪：OTel traceId 贯穿；与日志 reqId 关联
- 健康检查：GET /api/v1/admin/health 返回依赖探针（DB/Redis/Keycloak）
- 指标端点：GET /api/v1/admin/metrics（Prometheus）

健康检查响应示例：
```json
{
  "status": "ok",
  "checks": {
    "db": "ok",
    "redis": "ok",
    "keycloak": "degraded"
  },
  "meta": { "timestamp": "2025-01-01T00:00:00Z" }
}
```

## 8. 配置与环境变量
```bash
# 服务基础
PORT=3000
NODE_ENV=production
LOG_LEVEL=info
ALLOWED_ORIGINS=https://yourdomain.com,https://admin.yourdomain.com
REQUEST_ID_HEADER=X-Request-ID

# 会话/认证
SESSION_SECRET=please-change-it
CSRF_SECRET=please-change-it
KEYCLOAK_URL=https://auth.yourdomain.com
KEYCLOAK_REALM=payment-platform
KEYCLOAK_CLIENT_ID=payment-api
KEYCLOAK_CLIENT_SECRET=****

# 数据与缓存
DATABASE_URL=postgres://user:pass@pg:5432/app
REDIS_URL=redis://redis:6379/0

# 限流
RATE_LIMIT_WINDOW=60s
RATE_LIMIT_MAX=300
```

## 9. 核心端点（与 docs/api-design.md 一致）
- 认证：/api/v1/auth/*
- 用户：/api/v1/users/*
- 订单：/api/v1/orders/*
- 支付：/api/v1/payments/*
- 管理：/api/v1/admin/health, /api/v1/admin/metrics, /api/v1/admin/maintenance

## 10. 部署与运行
- Node 版本：对齐 versions.json（>= 20.0.0）
- 进程模型：1 进程 + 无状态；会话存 Redis；可横向扩展
- 反向代理：Nginx 在 /api/ 路由至 api-backend，开启 gzip、超时与安全头

Nginx 片段：
```nginx
location /api/ {
  proxy_pass http://api-backend:3000/;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Request-ID $request_id;
}
```

Dockerfile 片段：
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
```

## 实现要点对齐
- 全局前缀：所有路由挂载于 `api/v1`。
- 日志：`nestjs-pino` 结构化日志，开发环境 pretty 输出，透传 `X-Request-ID`。
- 原始报文：注册 `fastify-raw-body`（字段名 `rawBody`）用于支付回调等场景验签。
- 全局管线：ValidationPipe（白名单/类型转换）、响应包装拦截器、指标拦截器、统一异常过滤器。

## 11. 测试策略（docs/testing-strategy.md）
- 单元测试：Vitest 1.x，覆盖控制器/服务/守卫/过滤器
- 集成测试：Testcontainers（Postgres, Redis, Keycloak mock）
- 契约测试：Pact（前后端契约）
- 性能基线：关键接口 p95 目标参考 slo.yaml

示例（e2e 概要）：
```typescript
it('/api/v1/orders (POST) creates order', async () => {
  const res = await request(app.getHttpServer())
    .post('/api/v1/orders')
    .set('Idempotency-Key', 'web_1700000000_abc')
    .send({ items: [{ skuId: 'sku-1', quantity: 1 }] })
    .expect(201);
  expect(res.body.success).toBe(true);
});
```

## 12. 故障排查（docs/troubleshooting.md）
- 5xx 升高：检查外部依赖可用性（DB/Redis/Keycloak/支付网关）
- 超时：查看下游调用耗时分布；必要时降级/熔断
- CORS/CSRF：核对来源白名单与 Token 校验逻辑
- 幂等冲突：确认幂等键是否复用；检查去重表 TTL

## 13. SLO 对齐（slo.yaml）
- 试运行期：API 可用性 >= 99.0%，p95 < 500ms
- 生产期：API 可用性 >= 99.5%，p95 < 300ms
- 告警：错误预算 burn rate 规则参考 slo.yaml

## 14. 清单与验收
- [ ] 核心中间件（RequestId/Logger/Transform/Exception/RateLimit）生效
- [ ] 健康检查/指标端点返回正确
- [ ] 关键接口契约通过（Pact/Schema 校验）
- [ ] 压测 p95 达标；错误率 < 1%
- [ ] 日志脱敏&审计要求满足（userId, reqId 可关联）
