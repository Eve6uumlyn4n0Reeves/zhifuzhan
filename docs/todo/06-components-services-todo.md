# 06 组件/服务实现 TODO

必须先读：
- docs/components/README.md（组件清单与依赖关系）
- docs/api-design.md（统一响应/错误/分页/版本）
- docs/data-model.md（表/索引/金额单位）
- 组件文档：
  - docs/components/auth-service.md
  - docs/components/order-service.md
  - docs/components/payment-service.md
  - docs/components/inventory-service.md

任务（分组件，并行可拆）：

A. Auth Service（认证与授权）
1. 会话与认证
   - [ ] 按文档实现 JwtAuthGuard / RoleGuard 装配（Cookie 名称 session）
   - [ ] 路由保护与 @Roles 装饰器覆盖敏感端点
2. OIDC/Keycloak 集成
   - [ ] /auth/config /auth/callback /auth/me /auth/logout 实现与契约对齐
   - [ ] Keycloak realm/client 本地样例配置（dev）
3. CSRF 与速率限制
   - [ ] CSRF 中间件只对非幂等、且未携带 Bearer 的请求生效
   - [ ] 登录/回调等端点速率限制策略
4. 测试
   - [ ] 单元：token 验证成功/失败、角色判定
   - [ ] e2e：/auth/me 返回结构一致

B. Order Service（订单）
1. 领域与状态机
   - [ ] 实现状态机（draft→pending→paid→processing→delivered→completed 等）
   - [ ] 记录状态历史与副作用（释放/确认库存等）
2. 订单创建
   - [ ] 校验 SKU 可用与价格计算；限制每单/每项数量
   - [ ] 锁定库存（inventory-service 的 lockStock）
   - [ ] 幂等处理（Idempotency-Key）
3. 查询与取消/确认
   - [ ] 列表/详情/取消/确认端点与 api-design 契约一致
4. 测试
   - [ ] 单元：价格/规则/状态流转
   - [ ] e2e：并发下仅 1 单成功（库存=1）

C. Inventory Service（库存/兑换码）
1. 表与一致性
   - [ ] 使用 code_encrypted + code_salt 字段（文档已统一）
   - [ ] CHECK 约束：total=available+reserved+allocated
2. API
   - [ ] availability / batch-check / detail
   - [ ] admin: adjust/import-codes/reconcile
3. 逻辑
   - [ ] 行级锁实现 lock/release/deduct；兑换码池分配
   - [ ] 对账服务 reconcileAll，并输出差异
4. 测试
   - [ ] 并发锁定/防超卖用例
   - [ ] 对账修复用例

D. Payment Service（支付）
1. 网关适配
   - [ ] LTZF 适配器：total_fee 为元字符串（amount/100 保留 2 位）
   - [ ] 回调验签/IP 白名单/幂等
2. 支付流
   - [ ] create/query/refund 基础流转；更新 payment_records
   - [ ] 成功后发布 PaymentSuccessEvent → 订单流转
3. 测试
   - [ ] 单元：签名/金额转换/异常处理
   - [ ] 回调 e2e：白名单+验签通过=success

交叉事项（落地到所有服务）：
- [ ] 统一错误码与响应包裹 ApiResponse/ApiError（api-design）
- [ ] 日志脱敏（PII redaction）与 requestId 贯穿
- [ ] OpenAPI 注解与生成

验收标准：
- [ ] 四大服务具备核心端点并通过契约/单元/e2e 基线
- [ ] 支付→订单联动链路能在本地跑通
- [ ] 关键日志/指标可观察
