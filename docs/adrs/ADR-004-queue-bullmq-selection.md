# ADR-004: 任务队列选择 BullMQ（基于 Redis Streams）

## 状态
拟定（Proposed）

## 日期
2025-08-20

## 背景
项目需要可靠的异步任务处理机制（回调处理、对账、后台作业）。要求重试、调度、可观测性与水平扩展，且与 Node 生态紧密结合。

## 决策
采用 BullMQ 作为主要任务队列与 Worker 基础。

## 依据与动因
- 基于 Redis，易运维、成本低、生态成熟
- 功能完备（重试/延迟/并发/优先级等）
- 与 NestJS 集成成熟，易接入可观测性

## 影响与权衡
- 正向：快速落地、社区强
- 负向：
  - 对极端吞吐与严格顺序的场景，需评估 Kafka 等替代
  - Redis 作为单点需高可用部署（主从/哨兵/集群）

## 落地与执行
- apps/worker 与 packages/monitoring 对齐；统一 metrics 维度
- components/worker-service.md 文档化队列与作业分类
- deployment-guide.md 增加 Redis 高可用与容量规划建议

## 参考
- docs/architecture-overview.md
- versions.json
- docs/third-party-integrations.md

