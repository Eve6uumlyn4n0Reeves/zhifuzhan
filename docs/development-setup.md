# 开发环境搭建指南

## 系统要求

### 必需软件
- **Node.js**: 20.x LTS
- **pnpm**: 8.x+
- **Docker**: 24.x+
- **Docker Compose**: 2.x+
- **Git**: 2.40+

### 推荐工具
- **IDE**: VSCode + 推荐扩展包
- **数据库客户端**: DBeaver 或 pgAdmin
- **API测试**: Postman 或 Insomnia
- **Redis客户端**: RedisInsight

## 快速开始

### 1. 克隆项目
```bash
git clone https://github.com/your-org/payment-platform.git
cd payment-platform
```

### 2. 安装依赖
```bash
# 安装pnpm（如果未安装）
npm install -g pnpm

# 安装项目依赖
pnpm install
```

### 3. 环境配置
```bash
# 复制环境变量模板
cp .env.example .env.local

# 编辑环境变量
vim .env.local
```

### 4. 启动基础服务
```bash
# 启动数据库、Redis、Keycloak等基础服务
docker-compose -f docker-compose.dev.yml up -d

# 等待服务启动完成
./scripts/wait-for-services.sh
```

### 5. 数据库初始化
```bash
# 运行数据库迁移
pnpm db:migrate

# 导入测试数据
pnpm db:seed
```

### 6. 启动应用
```bash
# 启动后端API
pnpm dev:api

# 新终端启动前端
pnpm dev:web

# 新终端启动队列处理器
pnpm dev:worker
```

## 详细配置

### 环境变量配置
```bash
# .env.local
# 数据库配置
DATABASE_URL="postgresql://postgres:password@localhost:5432/payment_dev"
REDIS_URL="redis://localhost:6379/0"

# Keycloak配置
KEYCLOAK_URL="http://localhost:8080"
KEYCLOAK_REALM="payment-platform-dev"
KEYCLOAK_CLIENT_ID="payment-api-dev"
KEYCLOAK_CLIENT_SECRET="your-dev-client-secret"

# 应用配置
APP_ENV="development"
APP_URL="http://localhost:3000"
API_URL="http://localhost:3001"

# 安全配置
JWT_SECRET="your-dev-jwt-secret"
SESSION_SECRET="your-dev-session-secret"
ENCRYPTION_KEY="your-dev-encryption-key"

# 支付配置（测试环境）
LTZF_MCH_ID="test-merchant"
LTZF_API_KEY="test-api-key"
LTZF_GATEWAY="https://api-test.ltzf.cn"

# 邮件配置（开发环境使用MailHog）
SMTP_HOST="localhost"
SMTP_PORT="1025"
SMTP_USER=""
SMTP_PASS=""

# 日志配置
LOG_LEVEL="debug"
LOG_FORMAT="pretty"
```

### Docker Compose开发配置
```yaml
# docker-compose.dev.yml
version: '3.8'

services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: payment_dev
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    ports:
      - "5432:5432"
    volumes:
      - postgres_dev_data:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes

  keycloak:
    image: quay.io/keycloak/keycloak:22
    environment:
      KEYCLOAK_ADMIN: admin
      KEYCLOAK_ADMIN_PASSWORD: admin
      KC_DB: postgres
      KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak_dev
      KC_DB_USERNAME: postgres
      KC_DB_PASSWORD: password
      KC_HOSTNAME: localhost
      KC_HTTP_ENABLED: true
    ports:
      - "8080:8080"
    depends_on:
      - postgres
    volumes:
      - ./keycloak/realm-dev.json:/opt/keycloak/data/import/realm.json
    command: start-dev --import-realm

  mailhog:
    image: mailhog/mailhog:latest
    ports:
      - "1025:1025"  # SMTP
      - "8025:8025"  # Web UI

  minio:
    image: minio/minio:latest
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio_dev_data:/data
    command: server /data --console-address ":9001"

volumes:
  postgres_dev_data:
  minio_dev_data:
```

### VSCode配置
```json
// .vscode/settings.json
{
  "typescript.preferences.importModuleSpecifier": "relative",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true,
    "source.organizeImports": true
  },
  "eslint.workingDirectories": ["apps/api", "apps/web", "apps/worker"],
  "typescript.preferences.includePackageJsonAutoImports": "on",
  "files.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/.next": true
  }
}

// .vscode/extensions.json
{
  "recommendations": [
    "bradlc.vscode-tailwindcss",
    "esbenp.prettier-vscode",
    "dbaeumer.vscode-eslint",
    "ms-vscode.vscode-typescript-next",
    "ms-vscode.vscode-json",
    "redhat.vscode-yaml",
    "ms-vscode-remote.remote-containers",
    "ms-vscode.vscode-docker"
  ]
}
```

### 数据库初始化脚本
```sql
-- scripts/init-db.sql
-- 创建开发环境数据库
CREATE DATABASE payment_dev;
CREATE DATABASE keycloak_dev;

-- 创建测试数据库
CREATE DATABASE payment_test;

-- 创建用户和权限
CREATE USER payment_user WITH PASSWORD 'payment_pass';
GRANT ALL PRIVILEGES ON DATABASE payment_dev TO payment_user;
GRANT ALL PRIVILEGES ON DATABASE payment_test TO payment_user;

-- 启用必要的扩展
\c payment_dev;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

\c payment_test;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

## 开发工作流

### 1. 分支管理
```bash
# 创建功能分支
git checkout -b feature/payment-integration

# 提交代码
git add .
git commit -m "feat: add payment integration"

# 推送分支
git push origin feature/payment-integration

# 创建Pull Request
```

### 2. 代码质量检查
```bash
# 运行linting
pnpm lint

# 运行类型检查
pnpm type-check

# 运行测试
pnpm test

# 运行端到端测试
pnpm test:e2e
```

### 3. 数据库操作
```bash
# 创建新迁移
pnpm db:migration:create add_user_table

# 运行迁移
pnpm db:migrate

# 回滚迁移
pnpm db:rollback

# 重置数据库
pnpm db:reset

# 生成测试数据
pnpm db:seed
```

### 4. 调试配置
```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug API",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/apps/api/src/main.ts",
      "outFiles": ["${workspaceFolder}/apps/api/dist/**/*.js"],
      "env": {
        "NODE_ENV": "development"
      },
      "runtimeArgs": ["-r", "ts-node/register"],
      "sourceMaps": true,
      "cwd": "${workspaceFolder}/apps/api"
    },
    {
      "name": "Debug Tests",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/node_modules/.bin/vitest",
      "args": ["run", "--reporter=verbose"],
      "env": {
        "NODE_ENV": "test"
      },
      "console": "integratedTerminal"
    }
  ]
}
```

## 常见问题

### 1. 端口冲突
```bash
# 检查端口占用
lsof -i :3000
lsof -i :5432

# 杀死占用进程
kill -9 <PID>
```

### 2. 数据库连接失败
```bash
# 检查PostgreSQL状态
docker-compose -f docker-compose.dev.yml ps postgres

# 查看日志
docker-compose -f docker-compose.dev.yml logs postgres

# 重启服务
docker-compose -f docker-compose.dev.yml restart postgres
```

### 3. Keycloak配置问题
```bash
# 访问Keycloak管理控制台
open http://localhost:8080/admin

# 用户名: admin
# 密码: admin

# 导入realm配置
docker-compose -f docker-compose.dev.yml exec keycloak \
  /opt/keycloak/bin/kc.sh import --file /opt/keycloak/data/import/realm.json
```

### 4. 依赖安装问题
```bash
# 清理缓存
pnpm store prune

# 重新安装
rm -rf node_modules
rm pnpm-lock.yaml
pnpm install
```

## 有用的脚本

### 开发辅助脚本
```bash
# scripts/dev-setup.sh
#!/bin/bash
echo "🚀 设置开发环境..."

# 检查必需软件
command -v node >/dev/null 2>&1 || { echo "请安装 Node.js"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "请安装 pnpm"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "请安装 Docker"; exit 1; }

# 启动服务
echo "启动基础服务..."
docker-compose -f docker-compose.dev.yml up -d

# 等待服务就绪
echo "等待服务启动..."
./scripts/wait-for-services.sh

# 运行迁移
echo "运行数据库迁移..."
pnpm db:migrate

# 导入测试数据
echo "导入测试数据..."
pnpm db:seed

echo "✅ 开发环境设置完成！"
echo "🌐 前端: http://localhost:3000"
echo "🔧 API: http://localhost:3001"
echo "🔐 Keycloak: http://localhost:8080"
echo "📧 MailHog: http://localhost:8025"
```

### 服务等待脚本
```bash
# scripts/wait-for-services.sh
#!/bin/bash

wait_for_service() {
  local host=$1
  local port=$2
  local service=$3
  
  echo "等待 $service 启动..."
  while ! nc -z $host $port; do
    sleep 1
  done
  echo "✅ $service 已启动"
}

wait_for_service localhost 5432 "PostgreSQL"
wait_for_service localhost 6379 "Redis"
wait_for_service localhost 8080 "Keycloak"

echo "🎉 所有服务已启动完成！"
```
