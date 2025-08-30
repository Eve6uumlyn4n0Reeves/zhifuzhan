# 故障排查手册

## 快速诊断流程

### 1. 系统健康检查
```bash
# 检查所有服务状态
curl -f http://localhost:3001/health || echo "API服务异常"
curl -f http://localhost:3000/api/health || echo "前端服务异常"
curl -f http://localhost:8080/health || echo "Keycloak异常"

# 检查数据库连接
psql -h localhost -U postgres -d payment_dev -c "SELECT 1;" || echo "数据库连接异常"

# 检查Redis连接
redis-cli ping || echo "Redis连接异常"
```

### 2. 日志快速查看
```bash
# API服务日志
docker-compose logs -f api --tail=100

# 数据库日志
docker-compose logs -f postgres --tail=50

# Nginx日志
tail -f /var/log/nginx/error.log
tail -f /var/log/nginx/access.log
```

### 3. 性能快速检查
```bash
# 检查CPU和内存使用
top -p $(pgrep -f "node.*api")

# 检查数据库连接数
psql -h localhost -U postgres -d payment_dev -c "SELECT count(*) FROM pg_stat_activity;"

# 检查Redis内存使用
redis-cli info memory | grep used_memory_human
```

## 常见问题排查

### 应用启动问题

#### 问题：API服务启动失败
```bash
# 症状
Error: Cannot connect to database
Error: Redis connection failed
Error: Port 3001 already in use

# 排查步骤
1. 检查环境变量配置
   cat .env.local | grep -E "(DATABASE|REDIS|PORT)"

2. 检查端口占用
   lsof -i :3001
   
3. 检查数据库连接
   psql -h localhost -U postgres -d payment_dev -c "\l"
   
4. 检查Redis连接
   redis-cli ping

# 解决方案
# 杀死占用端口的进程
kill -9 $(lsof -t -i:3001)

# 重启数据库服务
docker-compose restart postgres

# 重启Redis服务
docker-compose restart redis
```

#### 问题：前端构建失败
```bash
# 症状
Error: Module not found
Error: TypeScript compilation failed
Error: Out of memory

# 排查步骤
1. 检查Node.js版本
   node --version  # 应该是20.x

2. 检查依赖安装
   pnpm install --frozen-lockfile

3. 清理缓存
   rm -rf .next
   rm -rf node_modules/.cache

4. 检查TypeScript配置
   pnpm type-check

# 解决方案
# 增加内存限制
export NODE_OPTIONS="--max-old-space-size=4096"

# 重新安装依赖
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### 数据库问题

#### 问题：数据库连接池耗尽
```bash
# 症状
Error: remaining connection slots are reserved
Error: too many clients already

# 排查步骤
1. 检查当前连接数
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT count(*), state FROM pg_stat_activity 
   WHERE datname = 'payment_dev' 
   GROUP BY state;"

2. 检查长时间运行的查询
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT pid, now() - pg_stat_activity.query_start AS duration, query 
   FROM pg_stat_activity 
   WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes';"

3. 检查锁等待
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT blocked_locks.pid AS blocked_pid,
          blocked_activity.usename AS blocked_user,
          blocking_locks.pid AS blocking_pid,
          blocking_activity.usename AS blocking_user,
          blocked_activity.query AS blocked_statement,
          blocking_activity.query AS current_statement_in_blocking_process
   FROM pg_catalog.pg_locks blocked_locks
   JOIN pg_catalog.pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
   JOIN pg_catalog.pg_locks blocking_locks ON blocking_locks.locktype = blocked_locks.locktype
   JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
   WHERE NOT blocked_locks.granted;"

# 解决方案
# 杀死长时间运行的查询
SELECT pg_terminate_backend(pid) FROM pg_stat_activity 
WHERE datname = 'payment_dev' AND state = 'idle in transaction' 
AND now() - query_start > interval '10 minutes';

# 调整连接池配置
# 在.env中增加
DATABASE_POOL_SIZE=20
DATABASE_POOL_TIMEOUT=30000
```

#### 问题：数据库性能慢
```bash
# 症状
API响应时间超过5秒
数据库CPU使用率高

# 排查步骤
1. 检查慢查询
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT query, mean_exec_time, calls, total_exec_time
   FROM pg_stat_statements 
   ORDER BY mean_exec_time DESC 
   LIMIT 10;"

2. 检查缺失的索引
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT schemaname, tablename, attname, n_distinct, correlation 
   FROM pg_stats 
   WHERE schemaname = 'public' 
   ORDER BY n_distinct DESC;"

3. 检查表大小
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT schemaname, tablename, 
          pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
   FROM pg_tables 
   WHERE schemaname = 'public' 
   ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;"

# 解决方案
# 添加缺失的索引
CREATE INDEX CONCURRENTLY idx_orders_user_created 
ON orders(user_id, created_at DESC);

# 更新表统计信息
ANALYZE;

# 重建索引（如果需要）
REINDEX INDEX CONCURRENTLY idx_orders_user_created;
```

### Redis问题

#### 问题：Redis内存不足
```bash
# 症状
Error: OOM command not allowed when used memory > 'maxmemory'

# 排查步骤
1. 检查内存使用
   redis-cli info memory

2. 检查大键
   redis-cli --bigkeys

3. 检查过期键
   redis-cli info keyspace

# 解决方案
# 清理过期键
redis-cli FLUSHDB

# 调整内存策略
redis-cli CONFIG SET maxmemory-policy allkeys-lru

# 增加内存限制
redis-cli CONFIG SET maxmemory 2gb
```

#### 问题：Redis连接超时
```bash
# 症状
Error: Redis connection timeout
Error: Connection lost

# 排查步骤
1. 检查网络连接
   telnet localhost 6379

2. 检查Redis配置
   redis-cli CONFIG GET timeout
   redis-cli CONFIG GET tcp-keepalive

3. 检查连接数
   redis-cli info clients

# 解决方案
# 调整超时配置
redis-cli CONFIG SET timeout 300

# 启用TCP keepalive
redis-cli CONFIG SET tcp-keepalive 60

# 重启Redis服务
docker-compose restart redis
```

### 支付相关问题

#### 问题：支付回调失败
```bash
# 症状
支付成功但订单状态未更新
回调接口返回500错误

# 排查步骤
1. 检查回调日志
   grep "payment.*callback" /var/log/app.log | tail -20

2. 检查签名验证
   curl -X POST http://localhost:3001/api/v1/payments/ltzf/notify \
   -H "Content-Type: application/x-www-form-urlencoded" \
   -d "mch_id=test&out_trade_no=test&sign=test"

3. 检查IP白名单
   grep "IP.*blocked" /var/log/nginx/access.log

4. 检查幂等性
   redis-cli KEYS "callback:*"

# 解决方案
# 手动处理失败的回调
curl -X POST http://localhost:3001/api/v1/admin/payments/manual-callback \
-H "Authorization: Bearer $ADMIN_TOKEN" \
-H "Content-Type: application/json" \
-d '{"orderId": "order-123", "status": "success"}'

# 清理幂等键
redis-cli DEL "callback:trade-123"

# 更新IP白名单
# 在nginx配置中添加支付网关IP
```

#### 问题：库存不一致
```bash
# 症状
显示有库存但下单失败
库存数量为负数

# 排查步骤
1. 检查库存表
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT sku_id, total_stock, available_stock, reserved_stock 
   FROM inventory_stocks 
   WHERE available_stock < 0 OR total_stock != available_stock + reserved_stock;"

2. 检查锁定记录
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT sku_id, COUNT(*), SUM(quantity) 
   FROM inventory_locks 
   WHERE released_at IS NULL AND expires_at < NOW() 
   GROUP BY sku_id;"

3. 检查兑换码状态
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT sku_id, status, COUNT(*) 
   FROM stock_codes 
   GROUP BY sku_id, status;"

# 解决方案
# 运行库存对账
curl -X POST http://localhost:3001/api/v1/admin/inventory/reconcile \
-H "Authorization: Bearer $ADMIN_TOKEN" \
-H "Content-Type: application/json" \
-d '{"fixDiscrepancies": true}'

# 清理过期锁定
psql -h localhost -U postgres -d payment_dev -c "
UPDATE inventory_locks 
SET released_at = NOW() 
WHERE released_at IS NULL AND expires_at < NOW();"

# 手动调整库存
psql -h localhost -U postgres -d payment_dev -c "
UPDATE inventory_stocks 
SET available_stock = total_stock - reserved_stock 
WHERE sku_id = 'sku-123';"
```

### 认证授权问题

#### 问题：Keycloak连接失败
```bash
# 症状
Error: Unable to connect to Keycloak
Error: Invalid token

# 排查步骤
1. 检查Keycloak服务状态
   curl -f http://localhost:8080/health

2. 检查Realm配置
   curl http://localhost:8080/realms/payment-platform/.well-known/openid_configuration

3. 检查客户端配置
   # 登录Keycloak管理控制台检查客户端设置

# 解决方案
# 重启Keycloak服务
docker-compose restart keycloak

# 重新导入Realm配置
docker-compose exec keycloak /opt/keycloak/bin/kc.sh import \
--file /opt/keycloak/data/import/realm.json

# 清理token缓存
redis-cli FLUSHDB
```

#### 问题：用户无法登录
```bash
# 症状
登录页面无响应
认证失败错误

# 排查步骤
1. 检查用户状态
   psql -h localhost -U postgres -d payment_dev -c "
   SELECT id, username, email, status 
   FROM users 
   WHERE email = 'user@example.com';"

2. 检查Keycloak用户
   # 在Keycloak管理控制台检查用户状态

3. 检查OIDC流程
   # 检查浏览器开发者工具的网络请求

# 解决方案
# 重置用户密码
# 在Keycloak管理控制台重置密码

# 激活用户账户
psql -h localhost -U postgres -d payment_dev -c "
UPDATE users SET status = 'active' WHERE email = 'user@example.com';"

# 清理用户会话
redis-cli --scan --pattern "sess:*" | xargs redis-cli DEL
```

## 性能问题排查

### 高CPU使用率
```bash
# 排查步骤
1. 找出CPU占用高的进程
   top -o %CPU

2. 分析Node.js进程
   node --prof app.js  # 生成性能分析文件
   node --prof-process isolate-*.log > processed.txt

3. 检查数据库查询
   # 启用慢查询日志
   psql -h localhost -U postgres -d payment_dev -c "
   ALTER SYSTEM SET log_min_duration_statement = 1000;
   SELECT pg_reload_conf();"

# 解决方案
# 优化慢查询
# 添加适当的索引
# 使用连接池
# 实现查询缓存
```

### 高内存使用率
```bash
# 排查步骤
1. 检查内存使用
   ps aux --sort=-%mem | head

2. 分析Node.js内存
   node --inspect app.js
   # 使用Chrome DevTools分析内存

3. 检查Redis内存
   redis-cli info memory

# 解决方案
# 增加swap空间
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# 优化应用内存使用
# 实现对象池
# 及时释放大对象
# 调整垃圾回收参数
```

## 监控和告警

### 设置基础监控
```bash
# 创建监控脚本
cat > /usr/local/bin/health-check.sh << 'EOF'
#!/bin/bash

# 检查API健康状态
if ! curl -f http://localhost:3001/health > /dev/null 2>&1; then
    echo "$(date): API服务异常" >> /var/log/health-check.log
    # 发送告警
fi

# 检查数据库连接
if ! pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
    echo "$(date): 数据库连接异常" >> /var/log/health-check.log
fi

# 检查Redis连接
if ! redis-cli ping > /dev/null 2>&1; then
    echo "$(date): Redis连接异常" >> /var/log/health-check.log
fi
EOF

chmod +x /usr/local/bin/health-check.sh

# 添加到crontab
echo "*/5 * * * * /usr/local/bin/health-check.sh" | crontab -
```

### 日志聚合
```bash
# 配置rsyslog收集应用日志
cat > /etc/rsyslog.d/50-app.conf << 'EOF'
# 应用日志
local0.*    /var/log/app.log

# 支付日志
local1.*    /var/log/payment.log

# 安全日志
local2.*    /var/log/security.log
EOF

systemctl restart rsyslog
```

## 应急处理

### 服务降级
```bash
# 启用维护模式
curl -X POST http://localhost:3001/api/v1/admin/maintenance \
-H "Authorization: Bearer $ADMIN_TOKEN" \
-d '{"enabled": true, "message": "系统维护中，预计30分钟后恢复"}'

# 禁用非核心功能
curl -X POST http://localhost:3001/api/v1/admin/features \
-H "Authorization: Bearer $ADMIN_TOKEN" \
-d '{"tickets": false, "reports": false}'
```

### 数据备份
```bash
# 紧急数据备份
pg_dump -h localhost -U postgres payment_dev > emergency_backup_$(date +%Y%m%d_%H%M%S).sql

# Redis数据备份
redis-cli BGSAVE
cp /var/lib/redis/dump.rdb backup_$(date +%Y%m%d_%H%M%S).rdb
```

### 回滚部署
```bash
# Docker回滚
docker-compose down
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# 数据库回滚
psql -h localhost -U postgres -d payment_dev -f rollback_migration.sql
```
