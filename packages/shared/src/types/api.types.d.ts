export interface ApiResponse<T = unknown> {
    success: true;
    data: T;
    meta: ResponseMeta;
}
export interface ApiErrorResponse {
    success: false;
    error: ErrorDetail;
    meta: ResponseMeta;
}
export interface ResponseMeta {
    requestId: string;
    timestamp: string;
    version: string;
}
export interface ErrorDetail {
    code: string;
    message: string;
    details?: Record<string, any> | undefined;
    field?: string;
}
export interface PaginatedResponse<T> {
    success: true;
    data: T[];
    pagination: PaginationMeta;
    meta: ResponseMeta;
}
export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
}
export interface PaginationQuery {
    page?: number;
    limit?: number;
    sort?: string;
    filter?: string;
}
export declare enum HttpStatus {
    OK = 200,
    CREATED = 201,
    NO_CONTENT = 204,
    BAD_REQUEST = 400,
    UNAUTHORIZED = 401,
    FORBIDDEN = 403,
    NOT_FOUND = 404,
    CONFLICT = 409,
    UNPROCESSABLE_ENTITY = 422,
    TOO_MANY_REQUESTS = 429,
    INTERNAL_SERVER_ERROR = 500,
    BAD_GATEWAY = 502,
    SERVICE_UNAVAILABLE = 503
}
export interface RequestHeaders {
    'Content-Type'?: string;
    'Accept'?: string;
    'Authorization'?: string;
    'X-Request-ID'?: string;
    'Idempotency-Key'?: string;
    'User-Agent'?: string;
    'X-CSRF-Token'?: string;
}
//# sourceMappingURL=api.types.d.ts.map