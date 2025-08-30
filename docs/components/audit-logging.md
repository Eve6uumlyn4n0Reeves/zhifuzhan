# 审计日志 (audit-logging)

## 范围
- 用户敏感操作、订单状态变更、支付回调与对账

## 规范
- 不可否认：写前带签名/指纹（可选）
- 字段：who/when/what/before/after/traceId/reqId
- 脱敏：PII/密钥/卡号

## 存储与查询
- 归档策略：冷热分层，长期存储在对象存储
- 检索：按实体ID与时间范围

