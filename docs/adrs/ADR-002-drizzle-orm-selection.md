# ADR-002: 选择 Drizzle ORM 作为类型安全的 ORM 层

## 状态
拟定（Proposed）

## 日期
2025-08-20

## 背景
需要在 TypeScript 技术栈下选择一款兼顾性能、类型安全与迁移管理的 ORM/SQL 工具，服务于支付平台对一致性与可审计的严格要求。候选包括 Prisma、TypeORM、Kysely + 原生 SQL、Drizzle ORM 等。

## 决策
采用 Drizzle ORM + drizzle-kit 作为主要 ORM/迁移工具。

## 依据与动因
- 类型安全：以 TS 类型驱动 SQL 构建与返回类型推导
- 运行时开销低：接近零运行时、贴近 SQL
- 迁移工具：drizzle-kit 提供结构化迁移与审计能力
- 性能与可控性：复杂查询可回退原生 SQL
- 对齐版本基线：见根目录 versions.json (drizzle >= 0.29)

## 影响与权衡
- 正向：
  - 类型安全 + 低开销，降低运行时问题
  - 迁移流程简单、易审计
- 负向：
  - 生态相对新，复杂查询需要更高的 SQL 能力
  - 与一些库集成资料少，需要范式样例

## 备选方案
- Prisma：开发体验优秀，但运行时/驱动层抽象厚，性能与灵活性权衡
- TypeORM：生态成熟，但装饰器与运行时开销、历史包袱较大
- Kysely：查询构建友好，但迁移与全栈范式需要自建规范

## 落地与执行
- packages/database 下提供 schema 与迁移脚手架
- CI 引入迁移检查与基线比对
- 数据变更评审要求：DDL 评审 + 回滚脚本

## 参考
- docs/architecture-overview.md
- versions.json
- docs/data-model.md

