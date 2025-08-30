# Worker 服务 (worker-service)

## 职责
- 支付成功异步处理、对账作业、清理任务

## 技术
- BullMQ + Redis，分队列与优先级
- 并发与重试策略按作业类型配置

## 结构
- 队列：payments, reconciliations, housekeeping
- 作业：payment-success, refund-process, inventory-reconcile

## 可观测性
- 指标：入队/出队/失败率/处理时长分位
- 日志：结构化，关联 traceId/reqId

## 运维
- 延迟/死信队列监控
- 配置：ENV 驱动，热更新需滚动发布

