# 快速上手（本地开发）

## 先决条件
- Node.js 20.x（参见根目录 `.nvmrc`）
- pnpm 8.x
- Docker（用于本地 Postgres/Redis）

## 安装与启动
```bash
pnpm install
pnpm dev:up        # 通过 docker-compose.dev.yml 启动依赖
pnpm db:migrate    # 运行数据库迁移
pnpm dev           # 并行启动 apps（web/api/worker）
```

## 必需环境变量
- 详见 `docs/config-map.md`
- 支付网关：
  - `PAYMENT_GATEWAY=ltzf`
  - `LTZF_MCH_ID`、`LTZF_KEY`、`LTZF_GATEWAY`、`LTZF_NOTIFY_URL`、`LTZF_RETURN_URL`
  - 回调白名单：`PAYMENT_WEBHOOK_IPS`

## 幂等性
- 创建类接口需提供 `Idempotency-Key` 请求头
- 重试返回 `Idempotent-Replayed: true`
- 详见 `docs/api-design.md` 与以下代码：
  - apps/api/src/modules/common/decorators/idempotent.decorator.ts:1
  - apps/api/src/modules/common/interceptors/idempotency.interceptor.ts:1
  - packages/database/src/schema/idempotency.ts:1

## 端点与健康检查
- API: `http://localhost:<PORT>/api/v1/*`（默认 3001）
- 健康与指标：`/api/v1/admin/health`，`/api/v1/admin/metrics`

## 日志与追踪
- Pino JSON 日志，开发环境 pretty 输出
- OpenTelemetry OTLP 导出，可通过 `OTEL_EXPORTER_OTLP_ENDPOINT` 配置
