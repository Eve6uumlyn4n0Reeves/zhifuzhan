"use strict";
// API 常量定义
Object.defineProperty(exports, "__esModule", { value: true });
exports.API_ROUTES = exports.DEFAULT_RATE_LIMIT_MAX = exports.DEFAULT_RATE_LIMIT_WINDOW = exports.CSRF_TOKEN_COOKIE_NAME = exports.SESSION_COOKIE_NAME = exports.CSRF_TOKEN_HEADER = exports.IDEMPOTENCY_KEY_HEADER = exports.REQUEST_ID_HEADER = exports.MIN_PAGE_SIZE = exports.MAX_PAGE_SIZE = exports.DEFAULT_PAGE_SIZE = exports.ApiErrorCode = exports.API_PREFIX = exports.API_VERSION = void 0;
exports.API_VERSION = 'v1';
exports.API_PREFIX = `/api/${exports.API_VERSION}`;
// 错误码枚举，与 docs/api-design.md 保持一致
var ApiErrorCode;
(function (ApiErrorCode) {
    // 通用错误 (1000-1999)
    ApiErrorCode["VALIDATION_ERROR"] = "VALIDATION_ERROR";
    ApiErrorCode["UNAUTHORIZED"] = "UNAUTHORIZED";
    ApiErrorCode["FORBIDDEN"] = "FORBIDDEN";
    ApiErrorCode["NOT_FOUND"] = "NOT_FOUND";
    ApiErrorCode["CONFLICT"] = "CONFLICT";
    ApiErrorCode["RATE_LIMITED"] = "RATE_LIMITED";
    ApiErrorCode["INTERNAL_ERROR"] = "INTERNAL_ERROR";
    // 业务错误 (2000-2999)
    ApiErrorCode["INSUFFICIENT_INVENTORY"] = "INSUFFICIENT_INVENTORY";
    ApiErrorCode["ORDER_EXPIRED"] = "ORDER_EXPIRED";
    ApiErrorCode["PAYMENT_FAILED"] = "PAYMENT_FAILED";
    ApiErrorCode["INVALID_COUPON"] = "INVALID_COUPON";
    // 用户错误 (3000-3999)
    ApiErrorCode["USER_NOT_FOUND"] = "USER_NOT_FOUND";
    ApiErrorCode["EMAIL_ALREADY_EXISTS"] = "EMAIL_ALREADY_EXISTS";
    ApiErrorCode["INVALID_CREDENTIALS"] = "INVALID_CREDENTIALS";
    // 系统错误 (4000-4999)
    ApiErrorCode["DATABASE_ERROR"] = "DATABASE_ERROR";
    ApiErrorCode["EXTERNAL_SERVICE_ERROR"] = "EXTERNAL_SERVICE_ERROR";
    ApiErrorCode["CONFIGURATION_ERROR"] = "CONFIGURATION_ERROR";
})(ApiErrorCode || (exports.ApiErrorCode = ApiErrorCode = {}));
// 默认分页配置
exports.DEFAULT_PAGE_SIZE = 20;
exports.MAX_PAGE_SIZE = 100;
exports.MIN_PAGE_SIZE = 1;
// 请求头常量
exports.REQUEST_ID_HEADER = 'X-Request-ID';
exports.IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
exports.CSRF_TOKEN_HEADER = 'X-CSRF-Token';
// 会话配置
exports.SESSION_COOKIE_NAME = 'session';
exports.CSRF_TOKEN_COOKIE_NAME = 'csrf-token';
// 速率限制
exports.DEFAULT_RATE_LIMIT_WINDOW = 60; // 秒
exports.DEFAULT_RATE_LIMIT_MAX = 300; // 请求数
// API 路由
exports.API_ROUTES = {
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
};
//# sourceMappingURL=api.constants.js.map