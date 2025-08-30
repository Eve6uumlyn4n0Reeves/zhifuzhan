## 数据模型与索引（Data Model & Indexing）

目标：在保持清晰的领域模型下，确保一致性、性能与可演进性。

### 1. 统一约束
- 主键：UUID（gen_random_uuid）
- 时间：timestamptz，默认 now()；更新触发器维护 updated_at
- 金额：最小货币单位的整数（amount_cents）+ currency + minor_unit
- 审计列：created_by/updated_by（可选）

### 2. 用户与身份
- users(id, username, email, ...)
- identity_accounts(user_id, provider, provider_account_id, is_primary)
- 角色来源：Keycloak；本地不重复维护角色，最多做缓存映射

### 3. 商品与库存
- categories、products、product_skus
- 库存策略：inventory_type(unlimited|limited|code_pool)
- code_pool：新增表 stock_codes(id, sku_id, code_encrypted, code_salt, status, locked_by, locked_at)

### 4. 兑换码
- redemption_codes：只存 code_encrypted + salt；channel/batch；expires_at
- redemption_logs：核销轨迹与风控

### 5. 订单/支付
- orders(order_no, user_id, total_amount_cents, currency, status, ...)
- order_items(order_id, sku_id, quantity, unit_price_cents, total_price_cents)
- payment_records(order_id, provider, transaction_id, amount_cents, status, callback_raw)
- 幂等表：idempotency_keys(key, scope, request_hash, status, response_hash, expires_at)

### 6. 工单与审计
- tickets、ticket_messages、audit_logs

### 7. 索引策略（示例）
- users(email)、identity_accounts(provider, provider_account_id)
- orders(user_id, status, created_at desc)、orders(order_no unique)
- order_items(order_id)、payment_records(order_id, status)
- redemption_codes(code_encrypted, status)、stock_codes(sku_id, status)

### 8. 分区与扩展
- 时间分区：orders 按月份 RANGE 分区（created_at）
- 读写分离：只读副本供查询；pgBouncer 连接池
- 演进到分片：按用户或订单号 hash 拆分（后期）

