#!/usr/bin/env bash
set -euo pipefail

# 检查 Docker 可用
if ! command -v docker >/dev/null 2>&1; then
  echo "❌ 未检测到 Docker，请安装 Docker Desktop 后重试"; exit 1; fi

# 选择 Compose 命令（兼容 v1 与 v2）
COMPOSE_CMD=""
if command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD="docker-compose"
elif docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD="docker compose"
else
  echo "❌ 未检测到 Docker Compose，请安装或启用 Docker Compose 插件"; exit 1
fi

echo "ℹ️ 使用 Compose 命令: $COMPOSE_CMD"

# 复制环境变量模板
if [ ! -f .env.local ] && [ -f .env.example ]; then
  cp .env.example .env.local
  echo "✅ 已复制 .env.example -> .env.local"
fi

# 启动基础服务
echo "🚀 启动 docker-compose.dev.yml..."
$COMPOSE_CMD -f docker-compose.dev.yml up -d

# 等待服务就绪
if [ -x ./scripts/wait-for-services.sh ]; then
  ./scripts/wait-for-services.sh
else
  echo "ℹ️ 未找到可执行的 wait-for-services.sh，跳过等待"
fi

echo "✅ 开发环境准备完成"

