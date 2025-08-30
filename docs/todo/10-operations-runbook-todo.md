# 10 运维与Runbook TODO

必须先读：
- docs/operations-runbook.md
- docs/troubleshooting.md

任务（顺序执行）：
1. 值班与告警
   - [ ] 定义 P1/P2/P3 分级与响应时间
   - [ ] 事件升级与联系人矩阵
2. 常见事件 SOP
   - [ ] 支付回调失败/订单卡死/数据库压力/Redis 异常 SOP 精炼为 Playbook
3. 标准操作
   - [ ] 变更与回滚、密钥轮换、备份恢复演练
4. 工具与脚本
   - [ ] 常用查询/日志检索/Trace定位脚本整理

验收标准：
- [ ] Playbook 文档化并回链到监控告警
- [ ] 季度恢复演练记录
- [ ] 值班矩阵可用
