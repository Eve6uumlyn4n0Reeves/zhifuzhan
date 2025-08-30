# 配置管理指南

## 配置分层策略

### 配置优先级（从高到低）
1. **运行时环境变量** - 容器/进程环境变量
2. **环境配置文件** - .env.production, .env.staging, .env.local
3. **基础配置文件** - .env.example
4. **代码默认值** - 应用内硬编码默认值

### 环境分离
```
configs/
├── .env.example          # 模板文件，包含所有配置项
├── .env.local            # 本地开发环境
├── .env.development      # 开发环境
├── .env.staging          # 预发布环境
├── .env.production       # 生产环境
└── docker/
    ├── dev.env           # Docker开发环境
    ├── staging.env       # Docker预发布环境
    └── prod.env          # Docker生产环境
```

## 配置项分类

### 1. 应用基础配置
```bash
# 应用信息
APP_NAME="Payment Platform"
# OpenTelemetry
OTEL_SERVICE_NAME="payment-api"
OTEL_EXPORTER_OTLP_ENDPOINT="http://localhost:4318"
APP_VERSION="1.0.0"
APP_ENV="production"  # development, staging, production
APP_DEBUG="false"
APP_URL="https://yourdomain.com"
API_URL="https://api.yourdomain.com"

# 服务端口
PORT="3001"
WEB_PORT="3000"
WORKER_PORT="3002"

# 日志配置
LOG_LEVEL="info"      # debug, info, warn, error
LOG_FORMAT="json"     # json, pretty
LOG_FILE_ENABLED="true"
LOG_FILE_PATH="/var/log/app.log"
```

### 2. 数据库配置
```bash
# PostgreSQL主库
DATABASE_URL="postgresql://user:pass@localhost:5432/payment_prod"
DATABASE_POOL_SIZE="20"
DATABASE_POOL_TIMEOUT="30000"
DATABASE_SSL="true"
DATABASE_SSL_REJECT_UNAUTHORIZED="true"

# PostgreSQL只读副本
DATABASE_READ_URL="postgresql://user:pass@readonly.localhost:5432/payment_prod"
DATABASE_READ_POOL_SIZE="10"

# 连接重试配置
DATABASE_RETRY_ATTEMPTS="3"
DATABASE_RETRY_DELAY="5000"
```

### 3. 缓存与队列配置
```bash
# Redis主实例
REDIS_URL="redis://localhost:6379/0"
# Worker 观测
WORKER_HOST="0.0.0.0"
WORKER_PORT="3002"
REDIS_PASSWORD="your_redis_password"
REDIS_TLS="true"
REDIS_POOL_SIZE="10"

# Redis集群配置（可选）
REDIS_CLUSTER_ENABLED="false"
REDIS_CLUSTER_NODES="redis1:6379,redis2:6379,redis3:6379"

# 队列配置
QUEUE_REDIS_URL="redis://localhost:6379/1"
QUEUE_DEFAULT_JOB_OPTIONS='{"removeOnComplete":100,"removeOnFail":50}'
QUEUE_CONCURRENCY="5"
```

### 4. 身份认证配置
```bash
# Keycloak配置
KEYCLOAK_URL="https://auth.yourdomain.com"
KEYCLOAK_REALM="payment-platform"
KEYCLOAK_CLIENT_ID="payment-api"
KEYCLOAK_CLIENT_SECRET="your_keycloak_client_secret"
KEYCLOAK_ADMIN_USERNAME="admin"
KEYCLOAK_ADMIN_PASSWORD="admin_password"

# JWT配置
JWT_SECRET="your_jwt_secret_key"
JWT_EXPIRES_IN="30m"
JWT_REFRESH_EXPIRES_IN="7d"

# 会话配置
SESSION_SECRET="your_session_secret"
SESSION_TIMEOUT="1800"  # 30分钟
SESSION_REDIS_DB="2"
```

### 5. 支付网关配置
```bash
# 蓝兔支付
LTZF_MCH_ID="your_merchant_id"
LTZF_API_KEY="your_api_key"
LTZF_GATEWAY="https://api.ltzf.cn"
LTZF_NOTIFY_URL="https://yourdomain.com/api/v1/payments/ltzf/notify"
LTZF_RETURN_URL="https://yourdomain.com/payment/result"
LTZF_WEBHOOK_IPS="1.2.3.4,5.6.7.8"

# 支付宝（可选）
ALIPAY_APP_ID="your_alipay_app_id"
ALIPAY_PRIVATE_KEY="your_alipay_private_key"
ALIPAY_PUBLIC_KEY="alipay_public_key"
ALIPAY_GATEWAY="https://openapi.alipay.com/gateway.do"
```

### 6. 安全配置
```bash
# 加密配置
ENCRYPTION_KEY="your_encryption_key"
ENCRYPTION_SALT="your_encryption_salt"
HASH_PEPPER="your_hash_pepper"

# CSRF配置
CSRF_SECRET="your_csrf_secret"
CSRF_ENABLED="true"

# 速率限制
RATE_LIMIT_ENABLED="true"
RATE_LIMIT_WINDOW="60000"    # 1分钟
RATE_LIMIT_MAX_REQUESTS="100"
RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS="false"

# CORS配置
CORS_ORIGINS="https://yourdomain.com,https://admin.yourdomain.com"
CORS_CREDENTIALS="true"
```

### 7. 第三方服务配置
```bash
# 邮件服务
EMAIL_PROVIDER="sendgrid"    # sendgrid, smtp
SENDGRID_API_KEY="your_sendgrid_api_key"
SENDGRID_FROM_EMAIL="noreply@yourdomain.com"
SENDGRID_FROM_NAME="Payment Platform"

# SMTP配置（备选）
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="your_email@gmail.com"
SMTP_PASS="your_email_password"

# 对象存储
STORAGE_PROVIDER="minio"     # minio, s3
MINIO_ENDPOINT="localhost"
MINIO_PORT="9000"
MINIO_ACCESS_KEY="minioadmin"
MINIO_SECRET_KEY="minioadmin"
MINIO_BUCKET="payment-platform"
MINIO_USE_SSL="false"

# 监控服务
SENTRY_DSN="https://your_sentry_dsn"
SENTRY_ENVIRONMENT="production"
SENTRY_TRACES_SAMPLE_RATE="0.1"
```

### 8. 业务配置
```bash
# 订单配置
ORDER_EXPIRY_MINUTES="30"
ORDER_NUMBER_PREFIX="PAY"
MAX_ITEMS_PER_ORDER="10"
MAX_QUANTITY_PER_ITEM="99"

# 库存配置
INVENTORY_LOCK_TIMEOUT="1800"  # 30分钟
INVENTORY_CHECK_ENABLED="true"
ALLOW_OVERSELL="false"

# 支付配置
PAYMENT_TIMEOUT="1800"         # 30分钟
PAYMENT_RETRY_ATTEMPTS="3"
PAYMENT_RETRY_DELAY="5000"

# 业务规则
MIN_ORDER_AMOUNT_CENTS="100"   # 最小订单金额1元
MAX_ORDER_AMOUNT_CENTS="10000000"  # 最大订单金额10万元
ENABLE_COUPON="true"
```

## 配置验证

### 配置验证器
```typescript
import { IsString, IsNumber, IsBoolean, IsUrl, IsOptional, validateSync } from 'class-validator';
import { Transform } from 'class-transformer';

export class AppConfig {
  @IsString()
  APP_NAME: string;

  @IsString()
  APP_ENV: string;

  @IsUrl()
  APP_URL: string;

  @Transform(({ value }) => parseInt(value))
  @IsNumber()
  PORT: number;

  @IsString()
  DATABASE_URL: string;

  @Transform(({ value }) => parseInt(value))
  @IsNumber()
  DATABASE_POOL_SIZE: number;

  @IsString()
  REDIS_URL: string;

  @IsString()
  KEYCLOAK_URL: string;

  @IsString()
  KEYCLOAK_CLIENT_SECRET: string;

  @IsString()
  JWT_SECRET: string;

  @IsString()
  ENCRYPTION_KEY: string;

  @IsOptional()
  @IsString()
  SENTRY_DSN?: string;

  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  RATE_LIMIT_ENABLED: boolean;
}

export function validateConfig(config: Record<string, unknown>): AppConfig {
  const validatedConfig = plainToClass(AppConfig, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed: ${errors.toString()}`);
  }

  return validatedConfig;
}
```

### 配置加载服务
```typescript
@Injectable()
export class ConfigService {
  private readonly config: AppConfig;

  constructor() {
    const config = {
      ...process.env,
      ...this.loadEnvFile(),
    };

    this.config = validateConfig(config);
  }

  get<T = string>(key: keyof AppConfig): T {
    return this.config[key] as T;
  }

  getOrThrow<T = string>(key: keyof AppConfig): T {
    const value = this.config[key];
    if (value === undefined || value === null) {
      throw new Error(`Configuration key "${key}" is required but not provided`);
    }
    return value as T;
  }

  private loadEnvFile(): Record<string, string> {
    const envFile = `.env.${process.env.NODE_ENV || 'development'}`;
    
    try {
      return dotenv.parse(fs.readFileSync(envFile));
    } catch (error) {
      console.warn(`Could not load ${envFile}, using process.env only`);
      return {};
    }
  }
}
```

## 敏感配置管理

### Docker Secrets
```yaml
# docker-compose.prod.yml
version: '3.8'

services:
  api:
    image: payment-platform/api:latest
    secrets:
      - database_password
      - jwt_secret
      - encryption_key
    environment:
      DATABASE_PASSWORD_FILE: /run/secrets/database_password
      JWT_SECRET_FILE: /run/secrets/jwt_secret
      ENCRYPTION_KEY_FILE: /run/secrets/encryption_key

secrets:
  database_password:
    external: true
  jwt_secret:
    external: true
  encryption_key:
    external: true
```

### 密钥加载工具
```typescript
@Injectable()
export class SecretManager {
  getSecret(key: string): string {
    // 优先从文件读取（Docker Secrets）
    const secretFile = process.env[`${key}_FILE`];
    if (secretFile && fs.existsSync(secretFile)) {
      return fs.readFileSync(secretFile, 'utf8').trim();
    }

    // 备选从环境变量读取
    const envValue = process.env[key];
    if (envValue) {
      return envValue;
    }

    throw new Error(`Secret "${key}" not found`);
  }

  getDatabaseUrl(): string {
    const baseUrl = process.env.DATABASE_URL;
    const password = this.getSecret('DATABASE_PASSWORD');
    
    // 替换URL中的密码占位符
    return baseUrl.replace(':PASSWORD@', `:${password}@`);
  }
}
```

## 配置热更新

### 动态配置服务
```typescript
@Injectable()
export class DynamicConfigService {
  private readonly configCache = new Map<string, any>();
  private readonly configWatchers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly redis: Redis,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async get<T>(key: string, defaultValue?: T): Promise<T> {
    // 先从缓存获取
    if (this.configCache.has(key)) {
      return this.configCache.get(key);
    }

    // 从Redis获取
    const value = await this.redis.get(`config:${key}`);
    if (value) {
      const parsedValue = JSON.parse(value);
      this.configCache.set(key, parsedValue);
      return parsedValue;
    }

    return defaultValue;
  }

  async set<T>(key: string, value: T): Promise<void> {
    // 更新Redis
    await this.redis.set(`config:${key}`, JSON.stringify(value));
    
    // 更新缓存
    this.configCache.set(key, value);
    
    // 发送配置变更事件
    this.eventEmitter.emit('config.changed', { key, value });
  }

  watchConfig(key: string, callback: (value: any) => void): void {
    // 清理旧的监听器
    if (this.configWatchers.has(key)) {
      clearInterval(this.configWatchers.get(key));
    }

    // 设置新的监听器
    const watcher = setInterval(async () => {
      const currentValue = this.configCache.get(key);
      const newValue = await this.get(key);
      
      if (JSON.stringify(currentValue) !== JSON.stringify(newValue)) {
        callback(newValue);
      }
    }, 5000); // 每5秒检查一次

    this.configWatchers.set(key, watcher);
  }
}
```

## 环境部署配置

### 开发环境
```bash
# .env.development
APP_ENV="development"
APP_DEBUG="true"
LOG_LEVEL="debug"
LOG_FORMAT="pretty"

DATABASE_URL="postgresql://postgres:password@localhost:5432/payment_dev"
REDIS_URL="redis://localhost:6379/0"

KEYCLOAK_URL="http://localhost:8080"
LTZF_GATEWAY="https://api-test.ltzf.cn"

RATE_LIMIT_ENABLED="false"
CORS_ORIGINS="http://localhost:3000"
```

### 生产环境
```bash
# .env.production
APP_ENV="production"
APP_DEBUG="false"
LOG_LEVEL="info"
LOG_FORMAT="json"

DATABASE_URL="postgresql://user:PASSWORD@prod-db:5432/payment_prod"
DATABASE_SSL="true"
REDIS_URL="redis://:PASSWORD@prod-redis:6379/0"

KEYCLOAK_URL="https://auth.yourdomain.com"
LTZF_GATEWAY="https://api.ltzf.cn"

RATE_LIMIT_ENABLED="true"
CORS_ORIGINS="https://yourdomain.com"
SENTRY_DSN="https://your_production_sentry_dsn"
```

## 配置检查脚本

### 配置验证脚本
```bash
#!/bin/bash
# scripts/validate-config.sh

echo "🔍 验证配置文件..."

# 检查必需的环境变量
required_vars=(
  "DATABASE_URL"
  "REDIS_URL"
  "JWT_SECRET"
  "ENCRYPTION_KEY"
  "KEYCLOAK_CLIENT_SECRET"
)

missing_vars=()

for var in "${required_vars[@]}"; do
  if [[ -z "${!var}" ]]; then
    missing_vars+=("$var")
  fi
done

if [[ ${#missing_vars[@]} -gt 0 ]]; then
  echo "❌ 缺少必需的环境变量:"
  printf '  - %s\n' "${missing_vars[@]}"
  exit 1
fi

# 检查数据库连接
echo "🔗 检查数据库连接..."
if ! pg_isready -d "$DATABASE_URL" > /dev/null 2>&1; then
  echo "❌ 数据库连接失败"
  exit 1
fi

# 检查Redis连接
echo "🔗 检查Redis连接..."
if ! redis-cli -u "$REDIS_URL" ping > /dev/null 2>&1; then
  echo "❌ Redis连接失败"
  exit 1
fi

# 检查Keycloak连接
echo "🔗 检查Keycloak连接..."
if ! curl -f "$KEYCLOAK_URL/health" > /dev/null 2>&1; then
  echo "❌ Keycloak连接失败"
  exit 1
fi

echo "✅ 所有配置检查通过！"
```

### 配置同步脚本
```bash
#!/bin/bash
# scripts/sync-config.sh

ENV=${1:-staging}
echo "🔄 同步 $ENV 环境配置..."

# 从配置管理系统拉取配置
kubectl get secret payment-platform-config -o jsonpath='{.data}' | \
  jq -r 'to_entries[] | "\(.key)=\(.value | @base64d)"' > .env.$ENV

# 验证配置
./scripts/validate-config.sh

echo "✅ 配置同步完成！"
```

## 最佳实践

### 1. 配置安全
- 敏感配置使用密钥管理系统
- 配置文件不包含明文密码
- 定期轮换密钥和证书
- 配置访问权限控制

### 2. 配置版本化
- 配置模板纳入版本控制
- 配置变更记录和审计
- 配置回滚机制
- 环境配置差异管理

### 3. 配置监控
- 配置变更告警
- 配置一致性检查
- 配置性能影响监控
- 配置错误自动恢复

### 4. 配置文档
- 配置项说明文档
- 配置变更影响分析
- 配置故障排查指南
- 配置最佳实践指南
