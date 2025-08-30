## 测试策略（Testing Strategy）

### 1. 分层测试
- 单元：服务/仓储/工具（Vitest/Jest）
- 集成：API + DB + Redis（Testcontainers）
- 契约：OpenAPI 兼容性测试（PR 阶段）
- E2E：Playwright（登录→下单→支付→回调→验收）

### 2. 覆盖率与质量闸
- 覆盖率门限：行/分支 80%+（关键模块更高）
- 静态检查：ESLint、TypeScript、tsec 安全规则
- SCA：Snyk/OWASP/Trivy；镜像签名校验

### 3. 专项测试
- 并发与幂等：扣减与核销的竞态测试
- 安全：CSRF/XSS/SQLi/SSRF 等自动化扫描
- 性能：k6/locust 压测脚本与基线

