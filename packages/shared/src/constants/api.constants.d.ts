export declare const API_VERSION = "v1";
export declare const API_PREFIX = "/api/v1";
export declare enum ApiErrorCode {
    VALIDATION_ERROR = "VALIDATION_ERROR",
    UNAUTHORIZED = "UNAUTHORIZED",
    FORBIDDEN = "FORBIDDEN",
    NOT_FOUND = "NOT_FOUND",
    CONFLICT = "CONFLICT",
    RATE_LIMITED = "RATE_LIMITED",
    INTERNAL_ERROR = "INTERNAL_ERROR",
    INSUFFICIENT_INVENTORY = "INSUFFICIENT_INVENTORY",
    ORDER_EXPIRED = "ORDER_EXPIRED",
    PAYMENT_FAILED = "PAYMENT_FAILED",
    INVALID_COUPON = "INVALID_COUPON",
    USER_NOT_FOUND = "USER_NOT_FOUND",
    EMAIL_ALREADY_EXISTS = "EMAIL_ALREADY_EXISTS",
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS",
    DATABASE_ERROR = "DATABASE_ERROR",
    EXTERNAL_SERVICE_ERROR = "EXTERNAL_SERVICE_ERROR",
    CONFIGURATION_ERROR = "CONFIGURATION_ERROR"
}
export declare const DEFAULT_PAGE_SIZE = 20;
export declare const MAX_PAGE_SIZE = 100;
export declare const MIN_PAGE_SIZE = 1;
export declare const REQUEST_ID_HEADER = "X-Request-ID";
export declare const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
export declare const CSRF_TOKEN_HEADER = "X-CSRF-Token";
export declare const SESSION_COOKIE_NAME = "session";
export declare const CSRF_TOKEN_COOKIE_NAME = "csrf-token";
export declare const DEFAULT_RATE_LIMIT_WINDOW = 60;
export declare const DEFAULT_RATE_LIMIT_MAX = 300;
export declare const API_ROUTES: {
    readonly AUTH: {
        readonly CONFIG: "/auth/config";
        readonly CALLBACK: "/auth/callback";
        readonly ME: "/auth/me";
        readonly REFRESH: "/auth/refresh";
        readonly LOGOUT: "/auth/logout";
        readonly CSRF_TOKEN: "/auth/csrf-token";
    };
    readonly USERS: {
        readonly LIST: "/users";
        readonly CREATE: "/users";
        readonly GET: "/users/:id";
        readonly UPDATE: "/users/:id";
        readonly DELETE: "/users/:id";
        readonly ORDERS: "/users/:id/orders";
    };
    readonly ORDERS: {
        readonly LIST: "/orders";
        readonly CREATE: "/orders";
        readonly GET: "/orders/:id";
        readonly CANCEL: "/orders/:id/cancel";
        readonly CONFIRM: "/orders/:id/confirm";
        readonly ITEMS: "/orders/:id/items";
    };
    readonly PAYMENTS: {
        readonly CREATE: "/payments/create";
        readonly STATUS: "/payments/:id/status";
        readonly REFUND: "/payments/:id/refund";
        readonly LTZF_NOTIFY: "/payments/ltzf/notify";
        readonly ALIPAY_NOTIFY: "/payments/alipay/notify";
    };
    readonly ADMIN: {
        readonly HEALTH: "/admin/health";
        readonly METRICS: "/admin/metrics";
        readonly MAINTENANCE: "/admin/maintenance";
    };
};
//# sourceMappingURL=api.constants.d.ts.map