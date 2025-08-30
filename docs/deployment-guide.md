## 部署指南（Deployment Guide）

### 1. 环境分层
- dev / staging / prod 三套；配置分层（基础、敏钥、环境差异）
- Cloudflare → Nginx → api/web/keycloak/db/redis/worker

### 2. 构建与镜像
- Node 20、pnpm；多阶段构建（builder → distroless/alpine）
- 镜像签名（cosign），SBOM（syft），漏洞扫描（grype）

### 3. Compose 样例
- 分文件：docker-compose.yml（公共）、docker-compose.prod.yml（生产覆盖）
- healthcheck、资源限制、只读文件系统、非 root

### 4. Nginx/WAF
- limit_req_zone 定义在主 http；server 仅使用
- 安全头：HSTS preload、CSP nonce、Referrer-Policy、Permissions-Policy、CORP/COOP/COEP

### 5. 数据库与迁移
- drizzle-kit migrate；迁移可回滚
- pgBouncer；只读副本配置与切换

### 6. 上线检查清单（关键）
- [ ] 镜像签名与漏洞扫描通过
- [ ] 数据库迁移与回滚脚本演练通过
- [ ] Keycloak Realm/Client/Role 导入完成，Admin MFA 生效
- [ ] 支付回调网关 IP 白名单、证书与签名验证通过
- [ ] 速率限制与 WAF 规则生效
- [ ] 监控与告警大盘上线，SLO 指标显示正常
- [ ] 备份策略生效（加密与恢复演练）

