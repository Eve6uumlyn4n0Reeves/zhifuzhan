# 架构综述（Architecture Overview）

## 目标与定位

构建面向生产的企业级支付平台，支持高并发、强一致性、零停机部署，具备完整的可观测性和故障恢复能力。

## 技术栈规范

### 版本约束
- **Node.js**: 20.x LTS
- **TypeScript**: 5.2+
- **NestJS**: 10.x
- **Next.js**: 14.x (App Router)
- **PostgreSQL**: 15.x/16.x
- **Redis**: 7.x
- **Keycloak**: 22.x

### 前端技术栈
```json
{
  "framework": "Next.js 14.0+",
  "runtime": "React 18",
  "styling": "Tailwind CSS 3.3+",
  "components": "shadcn/ui + Radix UI",
  "state": "TanStack Query + Zustand (minimal)",
  "forms": "React Hook Form + Zod",
  "i18n": "next-intl",
  "build": "Turbopack (dev) / Webpack (prod)"
}
```

### 后端技术栈
```json
{
  "framework": "NestJS 10.x + Fastify",
  "orm": "Drizzle ORM + drizzle-kit",
  "database": "PostgreSQL 15+ + pgBouncer",
  "cache": "Redis 7 + ioredis",
  "queue": "BullMQ + Redis Streams",
  "auth": "Keycloak 22 + nest-keycloak-connect",
  "validation": "Zod + class-validator",
  "logging": "Pino + OpenTelemetry",
  "testing": "Vitest + Testcontainers"
}
```

## 系统架构图

```mermaid
graph TB
    subgraph "CDN/WAF Layer"
        CF[Cloudflare]
        CF --> |"DDoS Protection<br/>Bot Management<br/>Rate Limiting"| WAF[WAF Rules]
    end

    subgraph "Gateway Layer"
        NGINX[Nginx Proxy]
        WAF --> NGINX
        NGINX --> |"Load Balance<br/>SSL Termination<br/>Security Headers"| LB[Load Balancer]
    end

    subgraph "Application Layer"
        LB --> WEB[Next.js Frontend]
        LB --> API[NestJS API]
        LB --> WORKER[BullMQ Worker]

        WEB --> |"RSC + Client Components"| BROWSER[Browser]
        API --> |"REST + OpenAPI"| CLIENT[API Clients]
        WORKER --> |"Async Processing"| QUEUE[Job Queue]
    end

    subgraph "Business Layer"
        API --> AUTH[Auth Service]
        API --> ORDER[Order Service]
        API --> PAY[Payment Service]
        API --> INV[Inventory Service]
        API --> TICKET[Ticket Service]

        AUTH --> KC[Keycloak]
        PAY --> GATEWAY[Payment Gateway]
    end

    subgraph "Data Layer"
        ORDER --> PG[(PostgreSQL)]
        PAY --> PG
        INV --> PG

        API --> REDIS[(Redis)]
        WORKER --> REDIS

        PG --> |"Backup"| S3[Object Storage]
    end

    subgraph "Observability"
        API --> PROM[Prometheus]
        WORKER --> PROM
        PROM --> GRAF[Grafana]

        API --> LOKI[Loki]
        WORKER --> LOKI

        API --> SENTRY[Sentry]
    end
```

## 模块架构

### Monorepo 结构
```
payment-platform/
├── apps/
│   ├── web/                 # Next.js 前端应用
│   ├── api/                 # NestJS API 服务
│   └── worker/              # BullMQ 队列处理器
├── packages/
│   ├── shared/              # 共享类型和工具
│   ├── database/            # Drizzle 数据库层
│   ├── auth/                # 认证授权模块
│   ├── payment/             # 支付集成模块
│   └── monitoring/          # 监控指标模块
├── tools/
│   ├── scripts/             # 部署和运维脚本
│   └── docker/              # Docker 配置文件
└── docs/                    # 技术文档
```

#### 附图（草案）
```mermaid
flowchart TB
  subgraph APPS[apps/]
    WEB[web - Next.js]
    API[api - NestJS]
    WORKER[worker - BullMQ]
  end

  subgraph PACKAGES[packages/]
    SHARED[shared]
    DB[database]
    AUTH[auth]
    PAY[payment]
    MON[monitoring]
  end

  WEB --> SHARED
  WEB --> AUTH

  API --> SHARED
  API --> DB
  API --> AUTH
  API --> PAY
  API --> MON

  WORKER --> SHARED
  WORKER --> DB
  WORKER --> PAY
  WORKER --> MON

  AUTH --> SHARED
  PAY --> SHARED
  MON --> SHARED
  DB --> SHARED
```


### 服务边界定义
```typescript
// 服务接口定义
interface ServiceBoundary {
  // 认证服务
  AuthService: {
    responsibilities: ['用户认证', 'JWT管理', '权限检查', '会话管理'];
    dependencies: ['Keycloak', 'Redis'];
    apis: ['/auth/*'];
  };

  // 订单服务
  OrderService: {
    responsibilities: ['订单创建', '状态管理', '业务规则', '库存协调'];
    dependencies: ['InventoryService', 'PaymentService'];
    apis: ['/orders/*'];
  };

  // 支付服务
  PaymentService: {
    responsibilities: ['支付创建', '回调处理', '对账', '退款'];
    dependencies: ['第三方支付网关'];
    apis: ['/payments/*'];
  };

  // 库存服务
  InventoryService: {
    responsibilities: ['库存管理', '锁定扣减', '兑换码池', '对账'];
    dependencies: ['PostgreSQL', 'Redis'];
    apis: ['/inventory/*'];
  };
}
```

## 核心设计原则

### 1. 安全优先 (Security First)
```yaml
security_principles:
  authentication:
    - "OIDC Authorization Code + PKCE"
    - "HttpOnly + Secure + SameSite cookies"
    - "JWT短期有效 + Refresh Token轮换"

  authorization:
    - "基于Keycloak角色的RBAC"
    - "API级别权限检查"
    - "资源级别访问控制"

  data_protection:
    - "金额以最小单位整数存储"
    - "敏感数据加密存储"
    - "PII数据脱敏日志"

  network_security:
    - "WAF + DDoS防护"
    - "IP白名单 + 地理位置限制"
    - "TLS 1.3 + HSTS"
```

### 2. 一致性保证 (Consistency Guarantee)
```typescript
// 事务一致性策略
interface ConsistencyStrategy {
  // 强一致性：订单-库存-支付
  strongConsistency: {
    scope: ['order_creation', 'inventory_deduction', 'payment_processing'];
    mechanism: 'database_transaction + row_level_locking';
    rollback: 'automatic_compensation';
  };

  // 最终一致性：审计日志-通知
  eventualConsistency: {
    scope: ['audit_logging', 'notification', 'reporting'];
    mechanism: 'event_sourcing + saga_pattern';
    reconciliation: 'scheduled_batch_jobs';
  };

  // 幂等性保证
  idempotency: {
    key_source: 'client_provided + auto_generated';
    storage: 'redis_with_ttl';
    scope: 'api_level + business_operation';
  };
}
```

### 3. 性能优化 (Performance Optimization)
```yaml
performance_strategy:
  caching:
    l1_cache: "应用内存缓存 (Node.js Map)"
    l2_cache: "Redis分布式缓存"
    cdn_cache: "Cloudflare边缘缓存"
    strategy: "Cache-Aside + Write-Through"

  database:
    connection_pool: "pgBouncer连接池"
    query_optimization: "预编译语句 + 索引优化"
    read_replica: "读写分离 + 负载均衡"
    partitioning: "按时间分区 (orders表)"

  api_optimization:
    framework: "Fastify (高性能HTTP)"
    serialization: "原生JSON + 流式响应"
    compression: "gzip + brotli"
    rate_limiting: "令牌桶 + 滑动窗口"
```

## SLO/SLI 指标体系

### 可用性目标
```yaml
availability_slo:
  overall_uptime: "99.95% (月度)"
  api_availability: "99.9% (单个API)"
  payment_availability: "99.99% (支付核心流程)"

  measurement_window: "30天滚动窗口"
  error_budget: "0.05% (约22分钟/月)"

  exclusions:
    - "计划维护窗口"
    - "第三方服务故障"
    - "不可抗力因素"
```

### 性能目标
```yaml
performance_slo:
  latency:
    p50: "< 100ms"
    p95: "< 200ms"
    p99: "< 400ms"
    p99.9: "< 1000ms"

  throughput:
    api_qps: "> 1000 requests/second"
    payment_tps: "> 100 transactions/second"
    concurrent_users: "> 5000 active sessions"

  error_rate:
    4xx_errors: "< 5% (客户端错误)"
    5xx_errors: "< 0.1% (服务器错误)"
    payment_failures: "< 1% (业务失败)"
```

### 业务指标
```yaml
business_slo:
  payment_success_rate: "> 99% (排除网关故障)"
  order_completion_rate: "> 95% (从创建到交付)"
  inventory_consistency: "> 99.99% (库存准确性)"
  data_durability: "99.999999999% (11个9)"
```

## 演进路径规划

### 阶段1：单体应用 (0-1000 用户)
```yaml
phase_1_mvp:
  architecture: "单体应用 + 模块化设计"
  deployment: "Docker Compose + 单机部署"
  database: "PostgreSQL单实例"
  cache: "Redis单实例"
  monitoring: "基础指标 + 日志"

  capacity:
    concurrent_users: "< 100"
    daily_orders: "< 1000"
    storage: "< 100GB"

  timeline: "2-3个月"
```

### 阶段2：服务分离 (1000-10000 用户)
```yaml
phase_2_scale:
  architecture: "前后端分离 + 读写分离"
  deployment: "Kubernetes + 多实例"
  database: "PostgreSQL主从 + pgBouncer"
  cache: "Redis Cluster"
  monitoring: "完整可观测性栈"

  capacity:
    concurrent_users: "< 1000"
    daily_orders: "< 10000"
    storage: "< 1TB"

  timeline: "3-6个月"
```

### 阶段3：微服务化 (10000+ 用户)
```yaml
phase_3_microservices:
  architecture: "领域驱动的微服务"
  deployment: "Kubernetes + Service Mesh"
  database: "分库分表 + 分布式事务"
  cache: "多级缓存 + 分布式锁"
  messaging: "Kafka + Event Sourcing"

  capacity:
    concurrent_users: "> 5000"
    daily_orders: "> 50000"
    storage: "> 10TB"

  timeline: "6-12个月"
```

## 技术决策记录 (ADR)

### ADR-001: 选择NestJS作为后端框架
```yaml
status: "已接受"
date: "2024-01-20"
context: "需要选择Node.js后端框架"
decision: "采用NestJS + Fastify"
consequences:
  positive:
    - "TypeScript原生支持"
    - "依赖注入和模块化"
    - "丰富的生态系统"
    - "企业级特性支持"
  negative:
    - "学习曲线相对陡峭"
    - "框架抽象层较厚"
```

### ADR-002: 选择Drizzle ORM
```yaml
status: "已接受"
date: "2024-01-20"
context: "需要选择TypeScript ORM"
decision: "采用Drizzle ORM"
consequences:
  positive:
    - "类型安全的SQL构建"
    - "零运行时开销"
    - "迁移工具完善"
    - "性能优异"
  negative:
    - "生态相对较新"
    - "复杂查询需要原生SQL"
```

## 参考文档

- [组件架构详情](./components/README.md)
- [安全架构设计](./security-architecture.md)
- [数据模型设计](./data-model.md)
- [API设计规范](./api-design.md)
- [部署运维指南](./deployment-guide.md)
- [Monorepo结构设计](./monorepo-structure.md)
- [技术栈版本管理](../versions.json)
- [服务等级目标](../slo.yaml)
- [演进路线规划](../milestones.md)
- [架构决策记录](./adrs/)

