// API 常量定义

export const API_VERSION = 'v1';
export const API_PREFIX = `/api/${API_VERSION}`;

// 错误码枚举，与 docs/api-design.md 保持一致
export enum ApiErrorCode {
  // 通用错误 (1000-1999)
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  RATE_LIMITED = 'RATE_LIMITED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',

  // 业务错误 (2000-2999)
  INSUFFICIENT_INVENTORY = 'INSUFFICIENT_INVENTORY',
  ORDER_EXPIRED = 'ORDER_EXPIRED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  INVALID_COUPON = 'INVALID_COUPON',

  // 用户错误 (3000-3999)
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  EMAIL_ALREADY_EXISTS = 'EMAIL_ALREADY_EXISTS',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',

  // 系统错误 (4000-4999)
  DATABASE_ERROR = 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
}

// 默认分页配置
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MIN_PAGE_SIZE = 1;

// 请求头常量
export const REQUEST_ID_HEADER = 'X-Request-ID';
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const CSRF_TOKEN_HEADER = 'X-CSRF-Token';

// 会话配置
export const SESSION_COOKIE_NAME = 'session';
export const CSRF_TOKEN_COOKIE_NAME = 'csrf-token';

// 速率限制
export const DEFAULT_RATE_LIMIT_WINDOW = 60; // 秒
export const DEFAULT_RATE_LIMIT_MAX = 300; // 请求数

// API 路由
export const API_ROUTES = {
  AUTH: {
    CONFIG: '/auth/config',
    CALLBACK: '/auth/callback',
    ME: '/auth/me',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    CSRF_TOKEN: '/auth/csrf-token',
  },
  USERS: {
    LIST: '/users',
    CREATE: '/users',
    GET: '/users/:id',
    UPDATE: '/users/:id',
    DELETE: '/users/:id',
    ORDERS: '/users/:id/orders',
  },
  ORDERS: {
    LIST: '/orders',
    CREATE: '/orders',
    GET: '/orders/:id',
    CANCEL: '/orders/:id/cancel',
    CONFIRM: '/orders/:id/confirm',
    ITEMS: '/orders/:id/items',
  },
  PAYMENTS: {
    CREATE: '/payments/create',
    STATUS: '/payments/:id/status',
    REFUND: '/payments/:id/refund',
    LTZF_NOTIFY: '/payments/ltzf/notify',
    ALIPAY_NOTIFY: '/payments/alipay/notify',
  },
  ADMIN: {
    HEALTH: '/admin/health',
    METRICS: '/admin/metrics',
    MAINTENANCE: '/admin/maintenance',
  },
} as const;
