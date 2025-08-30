# 11 第三方服务集成 TODO

必须先读：
- docs/third-party-integrations.md
- 组件：docs/components/payment-service.md（回调/幂等/签名）

任务（顺序执行）：
1. 支付网关（LTZF/支付宝）
   - [ ] 配置环境变量与网关端口/IP 白名单
   - [ ] 生成签名/验签工具；接入 HTTP 客户端超时/重试
   - [ ] 回调控制器：IP 白名单 + 验签 + 幂等
2. 身份认证（Keycloak/Discord）
   - [ ] Realm 导入/导出；client 配置（PKCE/redirectUris/webOrigins）
   - [ ] 用户同步服务（邮箱/昵称/头像/标记匿名）
3. 对象存储/邮件服务
   - [ ] MinIO 客户端上传/预签名/删除
   - [ ] SendGrid/Nodemailer 邮件发送（模板、发件域）

验收标准：
- [ ] 沙箱/测试环境联调通过
- [ ] 回调压测与幂等命中率统计
- [ ] 敏感配置来源清晰（不入库）
