# 09 部署与发布 TODO

必须先读：
- docs/deployment-guide.md
- docs/security-architecture.md（Nginx/WAF/安全头）

任务（顺序执行）：
1. 构建与镜像
   - [ ] Node 20 / pnpm 多阶段构建；SBOM/签名/漏洞扫描
2. Nginx/WAF
   - [ ] limit_req_zone 在 http 级；安全头（HSTS/CSP/COOP/COEP）
3. 数据库与迁移
   - [ ] drizzle-kit migrate/rollback 流程演练
   - [ ] pgBouncer 与只读副本切换脚本
4. 上线检查清单
   - [ ] 完成 deployment-guide.md 中 checklist 打勾

验收标准：
- [ ] 镜像扫描通过并签名
- [ ] 迁移回滚演练记录
- [ ] 上线 checklist 完成
