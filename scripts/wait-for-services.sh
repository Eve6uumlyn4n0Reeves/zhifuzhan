#!/usr/bin/env bash
set -euo pipefail

POSTGRES_HOST=${POSTGRES_HOST:-localhost}
POSTGRES_PORT=${POSTGRES_PORT:-5432}
REDIS_URL=${REDIS_URL:-redis://localhost:6379/0}
KEYCLOAK_URL=${KEYCLOAK_URL:-http://localhost:8080}

max_retries=60
sleep_sec=2

function wait_for_postgres() {
  echo "⏳ 等待 PostgreSQL (${POSTGRES_HOST}:${POSTGRES_PORT})..."
  for i in $(seq 1 $max_retries); do
    if pg_isready -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" >/dev/null 2>&1; then
      echo "✅ PostgreSQL 就绪"
      return 0
    fi
    sleep $sleep_sec
  done
  echo "❌ PostgreSQL 等待超时"
  return 1
}

function wait_for_redis() {
  echo "⏳ 等待 Redis ($REDIS_URL)..."
  for i in $(seq 1 $max_retries); do
    if redis-cli -u "$REDIS_URL" ping >/dev/null 2>&1; then
      echo "✅ Redis 就绪"
      return 0
    fi
    sleep $sleep_sec
  done
  echo "❌ Redis 等待超时"
  return 1
}

function wait_for_keycloak() {
  echo "⏳ 等待 Keycloak ($KEYCLOAK_URL/health)..."
  for i in $(seq 1 $max_retries); do
    if curl -fsS "$KEYCLOAK_URL/health" >/dev/null 2>&1; then
      echo "✅ Keycloak 就绪"
      return 0
    fi
    sleep $sleep_sec
  done
  echo "❌ Keycloak 等待超时"
  return 1
}

wait_for_postgres
wait_for_redis
wait_for_keycloak

echo "🎉 所有基础服务已就绪"

