# 05 数据建模与数据库 TODO

必须先读：
- docs/data-model.md
- docs/components/inventory-service.md（库存/兑换码表）
- docs/components/order-service.md（订单与锁）

任务（顺序执行）：
1. 统一主键与审计字段
   - [ ] UUID 主键、timestamptz、updated_at 触发器
2. 金额与精度
   - [ ] 统一最小货币单位（分）与 currency/minor_unit
3. 索引与分区
   - [ ] 根据 data-model.md 中索引策略创建首批索引
   - [ ] 为 orders 建立按月 RANGE 分区草案
4. 库存与兑换码
   - [ ] 统一使用 code_encrypted + code_salt 存储（已修正文档）
   - [ ] 校验库存 CHECK 约束与对账服务匹配
5. 迁移与回滚
   - [ ] 生成 drizzle 迁移脚手架与回滚脚本

验收标准：
- [ ] 迁移可跑/可回滚
- [ ] 索引/分区策略落地并可验证
- [ ] 库存/兑换码一致性脚本通过

