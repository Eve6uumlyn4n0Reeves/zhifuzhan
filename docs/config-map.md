# 配置映射（Config Map）

本表列出关键配置项与归属模块、用途、敏感度以及推荐覆盖环境。

- 敏感度：H=高敏（密钥/密码）、M=中敏（端点/URL）、L=低敏（开关/枚举）
- 环境覆盖：L=local，D=development，S=staging，P=production

| 配置项 | 模块 | 用途 | 敏感度 | 环境覆盖 |
|---|---|---|---|---|
| DATABASE_URL | 数据库 | 主库连接串 | H | L/D/S/P |
| DATABASE_POOL_SIZE | 数据库 | 连接池大小 | L | L/D/S/P |
| REDIS_URL | 缓存/队列 | Redis 连接 | M | L/D/S/P |
| QUEUE_REDIS_URL | 队列 | BullMQ 队列 | M | L/D/S/P |
| KEYCLOAK_URL | 认证 | 身份与授权服务地址 | M | L/D/S/P |
| KEYCLOAK_REALM | 认证 | Realm 名称 | L | L/D/S/P |
| KEYCLOAK_CLIENT_ID | 认证 | 客户端ID | M | L/D/S/P |
| KEYCLOAK_CLIENT_SECRET | 认证 | 客户端密钥 | H | D/S/P |
| JWT_SECRET | 安全 | JWT 签名密钥 | H | D/S/P |
| SESSION_SECRET | 安全 | 会话加密密钥 | H | L/D/S/P |
| ENCRYPTION_KEY | 安全 | 应用对称加密密钥 | H | D/S/P |
| CSRF_ENABLED | 安全 | CSRF 开关 | L | L/D/S/P |
| LTZF_MCH_ID | 支付 | 商户号 | H | D/S/P |
| LTZF_KEY | 支付 | API 密钥（实现使用的变量名） | H | D/S/P |
| LTZF_GATEWAY | 支付 | 网关地址 | M | L/D/S/P |
| LTZF_NOTIFY_URL | 支付 | 回调地址 | M | L/D/S/P |
| LTZF_RETURN_URL | 支付 | 前端回跳地址 | M | L/D/S/P |
| PAYMENT_GATEWAY | 支付 | 网关选择（ltzf/alipay） | L | L/D/S/P |
| PAYMENT_WEBHOOK_IPS | 支付 | 回调 IP 白名单 | L | D/S/P |
| EMAIL_PROVIDER | 第三方 | 邮件通道 | L | L/D/S/P |
| SENDGRID_API_KEY | 第三方 | SendGrid 密钥 | H | D/S/P |
| STORAGE_PROVIDER | 存储 | 对象存储类型 | L | L/D/S/P |
| MINIO_* | 存储 | MinIO 参数 | M | L/D/S/P |
| SENTRY_* | 可观测性 | 错误追踪配置 | M | D/S/P |
| RATE_LIMIT_ENABLED | 安全 | 速率限制开关 | L | L/D/S/P |
| CORS_ORIGINS | 安全 | 跨域允许来源 | L | L/D/S/P |

注：更多配置项详见 docs/configuration-management.md，变更需在 PR 描述中回链此文档。
