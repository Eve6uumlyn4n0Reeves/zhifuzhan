## 文档索引（产业级）

本项目采用行业标准的工程化文档分组，聚焦生产级稳定性、性能与安全。

- 01 架构综述：architecture-overview.md
- 02 安全架构：security-architecture.md
- 03 数据模型与索引：data-model.md
- 04 API 设计规范与契约：api-design.md
- 05 部署指南（多环境/灰度）：deployment-guide.md
- 06 运维与故障处置手册：operations-runbook.md
- 07 可观测性与监控：observability-monitoring.md
- 08 测试策略（单测/集成/契约/E2E）：testing-strategy.md
- 09 性能与容量规划：performance-guide.md

说明：
- 文档面向生产环境与客户交付，不包含 PRD（自用）
- 统一使用同一套术语、错误码和 SLO 目标，变更需在提交说明中指明关联文档

版本与维护：
- 文档版本与代码版本保持一致，采用 semver；每次发布在变更日志中列出文档更新要点
- 关键决策使用 ADR（Architecture Decision Record）记录，放置于 docs/adrs/

快速入口：
- 架构鸟瞰 → architecture-overview.md
- 安全与合规 → security-architecture.md
- 上线 checklist → deployment-guide.md#上线检查清单

