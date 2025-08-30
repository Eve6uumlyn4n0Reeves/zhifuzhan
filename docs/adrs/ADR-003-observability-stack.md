# ADR-003: 可观测性栈选择（Pino + OpenTelemetry + Prometheus + Loki + Grafana）

## 状态
拟定（Proposed）

## 日期
2025-08-20

## 背景
支付平台需要统一日志、指标、追踪能力，支撑 SLO/SLI 观测与问题快速定位。需选择标准化栈并在文档/代码/运维三侧统一。

## 决策
采用：
- 日志：Pino（结构化 JSON） + 采集到 Loki
- 指标：OpenTelemetry 指标 → Prometheus 拉取
- 追踪：OpenTelemetry Trace（W3C Trace Context）
- 可视化：Grafana（含告警）

## 依据与动因
- 生态成熟、成本可控，与 Node/NestJS 集成良好
- 对齐 slo.yaml 的指标与告警策略
- 统一上下文（reqId/traceId）贯穿日志与追踪

## 影响与权衡
- 正向：统一标准、易于跨组件关联定位
- 负向：
  - 初期接入/维护工作量上升
  - 指标卡尺与存储成本需要规划

## 落地与执行
- packages/monitoring 提供 OTel 封装、pino 序列化器、Nest 拦截器
- components/* 文档加入“可观测性”小节的统一字段
- docs/status-dashboard.md 引用 Grafana 面板链接
- 在 deployment-guide.md 增加 Loki/Prometheus/Grafana 最小化部署清单

## 参考
- docs/architecture-overview.md
- docs/observability-monitoring.md
- slo.yaml

