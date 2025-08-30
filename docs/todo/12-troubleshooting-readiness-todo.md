# 12 故障排查准备 TODO

必须先读：
- docs/troubleshooting.md
- docs/observability-monitoring.md

任务（顺序执行）：
1. 健康探针与自检脚本
   - [ ] /health 健康检查覆盖 API/Web/Keycloak
   - [ ] 定时 health-check.sh 安装到 crontab（如文档示例）
2. 日志与指标检索
   - [ ] 常见搜索命令整理（grep/rsyslog/PromQL）
   - [ ] 预置问题场景的检索模板（支付/库存/DB）
3. 快速缓解操作
   - [ ] 维护模式启用/禁用 API
   - [ ] 手工回调/库存对账/索引修复脚本

验收标准：
- [ ] 5分钟内定位范例问题
- [ ] 回滚与修复脚本可运行
- [ ] 文档与脚本互相回链
