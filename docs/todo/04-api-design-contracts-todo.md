# 04 API 设计与契约 TODO

必须先读：
- docs/api-design.md
- docs/security-architecture.md（认证/授权/CSRF/速率限制）

任务（顺序执行）：
1. 统一前缀与版本
   - [ ] 确认 /api/v1 前缀（docs/api-design.md）
   - [ ] 统一分页、错误响应、请求头（X-Request-ID/Idempotency-Key）
2. 端点契约与OpenAPI
   - [ ] 为认证、用户、订单、支付、库存、工单生成 OpenAPI 草案
   - [ ] 输出共用 schema（ApiResponse/ApiError/ResponseMeta）
3. 契约测试
   - [ ] 引入 Pact（或等价工具），给订单创建/支付创建写首个契约用例
   - [ ] 在 CI 的 PR 阶段执行契约兼容性检查
4. SLA/SLO 映射
   - [ ] 将 api-design.md 中的响应时间 SLA 转为 Prometheus histogram 目标

验收标准：
- [ ] OpenAPI 文档与示例生成
- [ ] CI 运行契约测试并通过
- [ ] 关键接口具备基线SLA映射

