# 监控与可观测性栈 (monitoring-stack)

## 组件
- Prometheus（指标拉取）
- Loki（日志存储）
- Grafana（可视化与告警）
- OpenTelemetry（SDK/Collector）

## 最小落地
- /admin/metrics 暴露指标
- pino JSON 日志 → promtail → Loki
- OTel Trace → Tempo/Jaeger（可选）

## 面板建议
- API 延迟/错误率/吞吐
- 支付成功率与回调延迟
- 库存锁冲突与对账差异

## Prometheus 告警规则示例
```yaml
groups:
  - name: api.rules
    rules:
      - alert: ApiHighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.01
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "API 5xx 错误率 > 1%"

      - alert: ApiP95LatencyHigh
        expr: histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le)) > 0.5
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "API p95 延迟 > 500ms"

  - name: worker.rules
    rules:
      - alert: WorkerJobFailuresHigh
        expr: increase(worker_jobs_processed_total{status="failed"}[5m]) > 10
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "Worker 5 分钟失败作业超过 10"
```

## Grafana 面板建议（指标映射）
- API：
  - 请求总量：`sum(rate(http_requests_total[1m]))`
  - 5xx 比例：`sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))`
  - 延迟分位：`histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le))`
- Worker：
  - 处理量：`sum(rate(worker_jobs_processed_total{status="success"}[1m]))`
  - 失败量：`sum(rate(worker_jobs_processed_total{status="failed"}[1m]))`
  - 作业 p95 耗时：`histogram_quantile(0.95, sum(rate(worker_job_duration_seconds_bucket[5m])) by (le))`
