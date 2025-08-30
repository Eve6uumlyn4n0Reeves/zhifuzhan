# 限流策略 (rate-limiting)

## 多层限流
- 边缘层（Cloudflare）：IP 级速率限制
- 网关层（Nginx）：路径级 burst/漏桶
- 应用层（API）：用户/令牌/操作粒度

## 应用层示意（Fastify/Nest）
```ts
// 伪代码
app.register(rateLimit, {
  max: 300,
  timeWindow: '1 minute',
  keyGenerator: (req) => req.user?.id || req.ip,
});
```

## 策略建议
- 登录/注册/支付等关键路径更严格
- 管理端独立阈值
- 指标/告警：突增与封禁观察

