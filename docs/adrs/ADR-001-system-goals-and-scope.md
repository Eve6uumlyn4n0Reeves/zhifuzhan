# ADR-001: 系统目标与范围 (System Goals & Scope)

## 状态
草案 (Draft)

## 日期
2025-08-19

## 背景
我们正在构建一个面向生产的企业级支付平台，需要在项目早期明确系统的目标、业务范围、技术边界与不做的内容，以支撑后续的架构设计、技术选型与里程碑规划。该ADR对齐 docs/README.md 与 docs/architecture-overview.md，并作为 01-架构与原则 的基石文档。

## 决策

### 系统目标（Goals）
1. 高可用性：整体可用性≥99.95%，支付核心链路≥99.99%
2. 强一致性：订单-库存-支付 强一致，支持可审计的对账与补偿流程
3. 高性能：常态 API p95 < 200ms；支持千级 QPS 的扩展能力
4. 安全合规：默认安全基线（OWASP/PCI），密钥与敏感数据最小暴露
5. 可观测性：日志/指标/追踪三栈齐备，可5分钟内定位范例问题
6. 可演进性：支持从 MVP→Scale→Microservices 的平滑演进

### 业务范围（In Scope）
- 认证与授权（Keycloak/OIDC）
- 订单创建/状态机/履约
- 支付受理/回调/幂等
- 库存管理与兑换码池
- 审计日志与对账（差异输出/修复）
- 基础监控与告警

### 非目标（Out of Scope, 初期不做）
- 复杂营销/促销引擎
- 高级数据分析/BI
- 第三方商户接入平台
- 多币种/跨境（可作为后续里程碑）
- 复杂风控规则引擎

### 技术边界与基线（Constraints）
- 后端：Node.js 20.x + TypeScript 5.2+ + NestJS 10.x（Fastify运行时）
- 前端：Next.js 14.x + React 18 + Tailwind CSS
- 数据：PostgreSQL 15+/16.x + Drizzle ORM；Redis 7.x
- 认证：Keycloak 22.x
- 构建/部署：Docker；后续Kubernetes（按里程碑推进）
- 版本管理：见根目录 versions.json；CI 持续进行版本合规探针
- SLO/SLI：见根目录 slo.yaml（MVP/Scale/Enterprise 阶段性目标）

### 架构与模块边界（Architecture & Boundaries）
- Monorepo：apps/*（web/api/worker）与 packages/*（shared/database/auth/payment/monitoring）
- 服务边界：对外通过 API 层暴露；内部通过共享包解耦领域能力
- 一致性：订单/库存/支付关键写入采用事务/行级锁/幂等键
- 可观测性：OpenTelemetry + pino 日志 + Prometheus 指标

### 风险与权衡（Consequences）
- 正向：
  - 强类型与模块化带来长期稳定性，易于扩展与测试
  - 清晰 SLO 与演进路线，降低“无目标优化”风险
  - 统一版本基线与CI探针，减少环境漂移问题
- 负向：
  - 初期学习与落地成本较高（Nest/Drizzle/OTel/Keycloak）
  - 默认安全与可观测性会带来一定运行与开发开销

## 备选方案（Alternatives）
- 轻量方案（Express/Prisma/无OTel）：上手快，但长期治理成本上升
- 全微服务起步：早期过度拆分，交付风险与复杂度较高

## 采纳与落实（Adoption）
- 文档：
  - 架构综述与Monorepo：docs/architecture-overview.md、docs/monorepo-structure.md
  - SLO/SLI：根目录 slo.yaml；在架构文档中保持回链
  - 版本基线：根目录 versions.json；CI版本探针 .github/workflows/version-check.yml
  - 里程碑：根目录 milestones.md（MVP/Scale/Microservices）
- 代码与流程：
  - 在创建仓库结构时遵循 packages/apps 边界
  - 关键链路强一致策略与幂等键规范纳入 API 设计与实现
  - 引入可观测性与日志脱敏基线，优先覆盖支付/订单链路

## 验收标准（与 01 清单一致）
- ADR 草案提交并评审通过（本文件）
- versions.json / slo.yaml / milestones.md 存在并在相关文档中有回链
- CI 版本探针运行通过，产出版本报告工件

## 参考
- docs/README.md
- docs/architecture-overview.md
- docs/monorepo-structure.md
- docs/security-architecture.md
- versions.json / slo.yaml

