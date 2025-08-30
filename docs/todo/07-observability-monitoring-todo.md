# 07 可观测性与监控 TODO

必须先读：
- docs/observability-monitoring.md
- docs/architecture-overview.md（SLO/SLI）

任务（顺序执行）：
1. 日志与追踪
   - [ ] 接入 OpenTelemetry（HTTP/DB/Redis 自动探针）
   - [ ] 统一 pino 日志，携带 trace_id/span_id、requestId
   - [ ] 应用 LogSanitizer（PII redaction）与 LoggingInterceptor
2. 指标与大盘
   - [ ] Prometheus 指标：HTTP总量/时延直方图/业务指标（payments_total 等）
   - [ ] Grafana 大盘：API/Worker/DB/Redis/业务
3. 告警
   - [ ] 转换 SLO → 告警规则（p95、错误率、支付成功率）
   - [ ] 设置值班路由与静默窗口
4. 终端到端链路
   - [ ] 支付主链路（登录→下单→支付→回调）带有Trace串联

验收标准：
- [ ] Grafana 可见关键大盘
- [ ] 触发样例告警并确认恢复
- [ ] Trace 串联链路完整
