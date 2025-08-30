# 组件模块文档

本目录包含系统各个核心组件的详细技术文档，每个组件独立设计、开发和部署。

## 组件架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        Gateway Layer                        │
│  nginx-gateway.md │ cloudflare-waf.md │ rate-limiting.md   │
└─────────────────────────────────────────────────────────────┘
                                │
┌─────────────────────────────────────────────────────────────┐
│                      Application Layer                      │
│   web-frontend.md │ api-backend.md │ worker-service.md     │
└─────────────────────────────────────────────────────────────┘
                                │
┌─────────────────────────────────────────────────────────────┐
│                       Business Layer                        │
│ auth-service.md │ order-service.md │ payment-service.md    │
│ inventory-service.md │ redemption-service.md │ ticket-service.md │
└─────────────────────────────────────────────────────────────┘
                                │
┌─────────────────────────────────────────────────────────────┐
│                        Data Layer                           │
│ postgres-database.md │ redis-cache.md │ audit-logging.md   │
└─────────────────────────────────────────────────────────────┘
                                │
┌─────────────────────────────────────────────────────────────┐
│                     Infrastructure Layer                    │
│ keycloak-identity.md │ monitoring-stack.md │ backup-system.md │
└─────────────────────────────────────────────────────────────┘
```

## 组件清单

### 网关层 (Gateway)
- nginx-gateway.md - Nginx反向代理配置与安全头 (待补充)
- cloudflare-waf.md - Cloudflare WAF规则与CDN配置 (待补充)
- rate-limiting.md - 多层限流策略与实现 (待补充)

### 应用层 (Application)
- web-frontend.md - Next.js前端架构与组件设计 (待补充)
- api-backend.md - NestJS API服务架构与中间件 (待补充)
- worker-service.md - BullMQ队列处理与异步任务 (待补充)

### 业务层 (Business)
- [auth-service.md](auth-service.md) - 身份认证与授权服务
- [order-service.md](order-service.md) - 订单管理与状态机
- [payment-service.md](payment-service.md) - 支付集成与回调处理
- [inventory-service.md](inventory-service.md) - 库存管理与扣减策略
- redemption-service.md - 兑换码生成与核销 (待补充)
- ticket-service.md - 工单系统与流程管理 (待补充)

### 数据层 (Data)
- postgres-database.md - 数据库设计与优化策略 (待补充)
- redis-cache.md - 缓存策略与分布式锁 (待补充)
- audit-logging.md - 审计日志与合规要求 (待补充)

### 基础设施层 (Infrastructure)
- keycloak-identity.md - Keycloak配置与集成 (待补充)
- monitoring-stack.md - 监控告警与可观测性 (待补充)
- backup-system.md - 备份恢复与灾难恢复 (待补充)

## 组件间依赖关系

```mermaid
graph TD
    A[web-frontend] --> B[nginx-gateway]
    B --> C[api-backend]
    C --> D[auth-service]
    C --> E[order-service]
    C --> F[payment-service]
    C --> G[inventory-service]
    C --> H[redemption-service]
    C --> I[ticket-service]
    
    E --> F
    E --> G
    E --> H
    
    J[worker-service] --> F
    J --> I
    
    D --> K[keycloak-identity]
    C --> L[postgres-database]
    C --> M[redis-cache]
    
    N[monitoring-stack] --> C
    N --> J
    N --> L
    N --> M
```

## 开发指南

每个组件文档包含：
- 功能职责与边界
- 技术架构与设计决策
- API接口与数据模型
- 配置参数与环境变量
- 部署与运维指南
- 测试策略与质量保证
- 故障排查与性能优化

## 模块化原则

1. **单一职责**：每个组件专注一个业务领域
2. **松耦合**：组件间通过标准接口通信
3. **高内聚**：相关功能集中在同一组件内
4. **可替换**：组件可独立升级或替换
5. **可测试**：每个组件可独立测试
