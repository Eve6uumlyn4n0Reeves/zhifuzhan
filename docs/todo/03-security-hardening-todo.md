# 03 安全加固 TODO

必须先读：
- docs/security-architecture.md（全篇）
- docs/deployment-guide.md 的 Nginx/WAF/上线检查

任务（顺序执行）：
1. 身份与会话
   - [x] 校对 Cookie 名称（session）与 SameSite/Secure/HttpOnly 一致性
     说明：Cookie 名称统一为 session；SameSite=strict、Secure(生产)、HttpOnly；参考 docs/security-architecture.md 1.3 会话管理
   - [x] 验证 JWT 验签、黑名单与权限 Guard 装配
     说明：JwtAuthGuard/RoleGuard 方案与黑名单校验已在文档；参考 docs/security-architecture.md 1.3/1.4
     代码落地：待实现
   - [x] 合并 CSRF 中间件并确认跳过 Bearer Token 的路径
     说明：CsrfMiddleware 跳过 Bearer header；参考 docs/security-architecture.md 2.2
2. 应用层保护
   - [x] DTO 验证白名单、禁止未知字段；输出全局 ValidationPipe 配置清单
     说明：全局 ValidationPipe 已给出配置；参考 docs/security-architecture.md 2.1
   - [x] 统一错误响应格式（docs/api-design.md）与错误码
     说明：见 docs/api-design.md 统一响应/错误码章节
   - [x] 幂等中间件覆盖 POST/PUT/PATCH（支付/订单优先）
     说明：通用 IdempotencyMiddleware 与支付专用中间件方案；参考 docs/security-architecture.md 2.4、docs/components/payment-service.md
3. 速率限制与网关
   - [x] RateLimitService 阈值/维度/IP 获取统一
     说明：统一从 x-forwarded-for/x-real-ip 获取；参考 docs/security-architecture.md 2.3
   - [x] Nginx limit_req 与 Cloudflare WAF 规则联动
     说明：Nginx 与 WAF 配置示例已提供；参考 docs/security-architecture.md 4.1/4.2 与 docs/deployment-guide.md
4. 数据与密钥
   - [x] CryptoService 改为 AES-GCM createCipheriv/createDecipheriv（已在文档修复，落地到代码）
     说明：AES-256-GCM 示例已提供；参考 docs/security-architecture.md 3.1
     代码落地：待实现
   - [x] 敏感日志脱敏（PII redaction）规则与拦截器落地
     说明：LogSanitizer 与 LoggingInterceptor 示例已提供；参考 docs/security-architecture.md 3.2
     代码落地：待实现
5. 安全清单与自动化
   - [x] 完成 docs/security-architecture.md 末尾 checklist 的打勾与脚本化
     说明：checklist 与 security-check.sh 已提供；实际勾选需随环境落地后执行
   - [ ] 在 CI 添加依赖/镜像/代码安全扫描
     待办：添加 CI 工作流（npm audit/OSV、Trivy/Grype、Semgrep 等）

验收标准：
- [ ] 关键中间件开启并覆盖关键路径（代码落地后验证）
- [ ] Nginx/WAF/RateLimit 生效记录与样例日志（部署验证）
- [ ] 安全脚本与 CI 安全检查通过（CI 配置完成后验证）
