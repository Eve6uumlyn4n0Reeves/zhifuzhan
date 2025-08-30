# Monorepo结构设计

## 概述
基于业务领域和技术边界的Monorepo结构设计，支持模块化开发和渐进式演进。

## 目录结构

```
payment-platform/
├── apps/                           # 应用层 - 可独立部署的应用
│   ├── web/                        # Next.js前端应用
│   │   ├── src/
│   │   │   ├── app/                # App Router页面
│   │   │   │   ├── (auth)/         # 认证相关页面组
│   │   │   │   │   ├── login/
│   │   │   │   │   └── register/
│   │   │   │   ├── (dashboard)/    # 仪表板页面组
│   │   │   │   │   ├── orders/
│   │   │   │   │   ├── payments/
│   │   │   │   │   └── inventory/
│   │   │   │   ├── layout.tsx      # 根布局
│   │   │   │   ├── page.tsx        # 首页
│   │   │   │   └── globals.css     # 全局样式
│   │   │   ├── components/         # 页面级组件
│   │   │   │   ├── forms/          # 表单组件
│   │   │   │   ├── layouts/        # 布局组件
│   │   │   │   └── providers/      # Context提供者
│   │   │   ├── hooks/              # 自定义Hooks
│   │   │   ├── lib/                # 工具函数
│   │   │   └── types/              # 类型定义
│   │   ├── public/                 # 静态资源
│   │   ├── package.json
│   │   ├── next.config.js
│   │   ├── tailwind.config.js
│   │   └── tsconfig.json
│   │
│   ├── api/                        # NestJS API服务
│   │   ├── src/
│   │   │   ├── modules/            # 业务模块
│   │   │   │   ├── auth/           # 认证模块
│   │   │   │   │   ├── auth.controller.ts
│   │   │   │   │   ├── auth.service.ts
│   │   │   │   │   ├── auth.module.ts
│   │   │   │   │   ├── dto/        # 数据传输对象
│   │   │   │   │   ├── guards/     # 守卫
│   │   │   │   │   └── strategies/ # 认证策略
│   │   │   │   ├── orders/         # 订单模块
│   │   │   │   │   ├── orders.controller.ts
│   │   │   │   │   ├── orders.service.ts
│   │   │   │   │   ├── orders.module.ts
│   │   │   │   │   ├── dto/
│   │   │   │   │   └── entities/
│   │   │   │   ├── payments/       # 支付模块
│   │   │   │   ├── inventory/      # 库存模块
│   │   │   │   └── tickets/        # 票务模块
│   │   │   ├── common/             # 通用模块
│   │   │   │   ├── decorators/     # 装饰器
│   │   │   │   ├── filters/        # 异常过滤器
│   │   │   │   ├── interceptors/   # 拦截器
│   │   │   │   ├── pipes/          # 管道
│   │   │   │   └── middleware/     # 中间件
│   │   │   ├── config/             # 配置
│   │   │   ├── main.ts             # 应用入口
│   │   │   └── app.module.ts       # 根模块
│   │   ├── test/                   # 测试文件
│   │   ├── package.json
│   │   ├── nest-cli.json
│   │   └── tsconfig.json
│   │
│   └── worker/                     # BullMQ队列处理器
│       ├── src/
│       │   ├── processors/         # 任务处理器
│       │   │   ├── payment.processor.ts
│       │   │   ├── notification.processor.ts
│       │   │   ├── inventory.processor.ts
│       │   │   └── audit.processor.ts
│       │   ├── jobs/               # 任务定义
│       │   ├── config/             # 配置
│       │   └── main.ts             # 入口文件
│       ├── package.json
│       └── tsconfig.json
│
├── packages/                       # 共享包 - 可复用的模块
│   ├── shared/                     # 共享类型和工具
│   │   ├── src/
│   │   │   ├── types/              # 通用类型定义
│   │   │   │   ├── api.types.ts    # API接口类型
│   │   │   │   ├── business.types.ts # 业务实体类型
│   │   │   │   └── common.types.ts # 通用类型
│   │   │   ├── utils/              # 工具函数
│   │   │   │   ├── validation.ts   # 验证工具
│   │   │   │   ├── formatting.ts   # 格式化工具
│   │   │   │   ├── crypto.ts       # 加密工具
│   │   │   │   └── date.ts         # 日期工具
│   │   │   ├── constants/          # 常量定义
│   │   │   │   ├── api.constants.ts
│   │   │   │   ├── business.constants.ts
│   │   │   │   └── error.constants.ts
│   │   │   └── schemas/            # Zod验证模式
│   │   │       ├── auth.schema.ts
│   │   │       ├── order.schema.ts
│   │   │       └── payment.schema.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── database/                   # Drizzle数据库层
│   │   ├── src/
│   │   │   ├── schema/             # 数据库模式
│   │   │   │   ├── users.ts        # 用户表
│   │   │   │   ├── orders.ts       # 订单表
│   │   │   │   ├── payments.ts     # 支付表
│   │   │   │   ├── inventory.ts    # 库存表
│   │   │   │   ├── tickets.ts      # 票务表
│   │   │   │   └── audit.ts        # 审计表
│   │   │   ├── migrations/         # 数据库迁移
│   │   │   ├── seeds/              # 种子数据
│   │   │   ├── client.ts           # 数据库客户端
│   │   │   └── index.ts            # 导出入口
│   │   ├── drizzle.config.ts       # Drizzle配置
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── auth/                       # 认证授权模块
│   │   ├── src/
│   │   │   ├── providers/          # 认证提供者
│   │   │   │   ├── keycloak.provider.ts
│   │   │   │   └── jwt.provider.ts
│   │   │   ├── guards/             # 认证守卫
│   │   │   │   ├── auth.guard.ts
│   │   │   │   └── roles.guard.ts
│   │   │   ├── decorators/         # 装饰器
│   │   │   │   ├── auth.decorator.ts
│   │   │   │   └── roles.decorator.ts
│   │   │   ├── types/              # 认证类型
│   │   │   └── utils/              # 认证工具
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── payment/                    # 支付集成模块
│   │   ├── src/
│   │   │   ├── gateways/           # 支付网关
│   │   │   │   ├── alipay.gateway.ts
│   │   │   │   ├── wechat.gateway.ts
│   │   │   │   └── base.gateway.ts
│   │   │   ├── processors/         # 支付处理器
│   │   │   ├── webhooks/           # 回调处理
│   │   │   ├── types/              # 支付类型
│   │   │   └── utils/              # 支付工具
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── monitoring/                 # 监控指标模块
│       ├── src/
│       │   ├── metrics/            # 指标收集
│       │   │   ├── business.metrics.ts
│       │   │   ├── system.metrics.ts
│       │   │   └── custom.metrics.ts
│       │   ├── logging/            # 日志处理
│       │   │   ├── logger.ts
│       │   │   ├── formatters.ts
│       │   │   └── transports.ts
│       │   ├── tracing/            # 链路追踪
│       │   │   ├── tracer.ts
│       │   │   └── spans.ts
│       │   └── health/             # 健康检查
│       │       ├── checks.ts
│       │       └── indicators.ts
│       ├── package.json
│       └── tsconfig.json
│
├── tools/                          # 工具和脚本
│   ├── scripts/                    # 运维脚本
│   │   ├── deploy.sh               # 部署脚本
│   │   ├── backup.sh               # 备份脚本
│   │   ├── migrate.sh              # 迁移脚本
│   │   └── health-check.sh         # 健康检查
│   ├── docker/                     # Docker配置
│   │   ├── Dockerfile.api          # API服务镜像
│   │   ├── Dockerfile.web          # Web应用镜像
│   │   ├── Dockerfile.worker       # Worker镜像
│   │   └── docker-compose.yml      # 本地开发环境
│   └── k8s/                        # Kubernetes配置
│       ├── namespace.yaml
│       ├── configmap.yaml
│       ├── secret.yaml
│       ├── deployment.yaml
│       └── service.yaml
│
├── docs/                           # 技术文档
├── .github/                        # GitHub配置
│   └── workflows/                  # CI/CD工作流
├── package.json                    # 根package.json
├── pnpm-workspace.yaml             # pnpm工作空间配置
├── turbo.json                      # Turbo构建配置
├── versions.json                   # 版本管理
├── slo.yaml                        # SLO目标 (待创建)
├── milestones.md                   # 演进路线 (待创建)
└── README.md                       # 项目说明
```

## 模块依赖关系

```mermaid
graph TB
    subgraph "应用层 (apps/)"
        WEB[web - Next.js前端]
        API[api - NestJS API]
        WORKER[worker - BullMQ处理器]
    end
    
    subgraph "共享包层 (packages/)"
        SHARED[shared - 共享类型工具]
        DB[database - 数据库层]
        AUTH[auth - 认证模块]
        PAY[payment - 支付模块]
        MON[monitoring - 监控模块]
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

## 包管理策略

### 工作空间配置 (pnpm-workspace.yaml)
```yaml
packages:
  - 'apps/*'
  - 'packages/*'
  - 'tools/*'
```

### 依赖管理原则
1. **共享依赖**: 在根package.json中管理通用依赖
2. **特定依赖**: 在各自package.json中管理特定依赖
3. **版本统一**: 使用pnpm的版本锁定机制
4. **构建优化**: 使用Turbo进行增量构建

### 构建配置 (turbo.json)
```json
{
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "lint": {},
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

## 服务边界定义

### 应用边界
- **web**: 用户界面，负责展示和交互
- **api**: 业务逻辑，提供REST API
- **worker**: 异步处理，处理后台任务

### 包边界
- **shared**: 跨应用共享的类型、工具、常量
- **database**: 数据访问层，统一数据库操作
- **auth**: 认证授权，统一身份管理
- **payment**: 支付集成，封装第三方支付
- **monitoring**: 可观测性，统一监控指标

## 演进策略

### 阶段1: 单体结构 (当前)
- 所有代码在同一个仓库
- 模块化设计但统一部署
- 共享数据库和缓存

### 阶段2: 服务分离
- 前后端独立部署
- API和Worker分离
- 保持共享包结构

### 阶段3: 微服务化
- 按业务域拆分服务
- 独立的数据库
- 事件驱动通信

## 开发工作流

### 本地开发
```bash
# 安装依赖
pnpm install

# 启动开发环境
pnpm dev

# 运行测试
pnpm test

# 构建所有包
pnpm build
```

### 包开发
```bash
# 在特定包中工作
cd packages/shared
pnpm dev

# 添加依赖到特定包
pnpm add lodash --filter=@payment-platform/shared

# 运行特定包的脚本
pnpm --filter=@payment-platform/api test
```

## 最佳实践

### 命名约定
- 包名: `@payment-platform/package-name`
- 文件名: kebab-case
- 组件名: PascalCase
- 函数名: camelCase

### 导入导出
- 使用绝对路径导入包
- 统一的导出入口 (index.ts)
- 避免循环依赖

### 类型安全
- 严格的TypeScript配置
- 共享类型定义
- 运行时验证 (Zod)

### 测试策略
- 单元测试: 每个包独立测试
- 集成测试: 跨包功能测试
- E2E测试: 完整用户流程测试
