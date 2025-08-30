"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var HttpExceptionFilter_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpExceptionFilter = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@payment-platform/shared");
const uuid_1 = require("uuid");
let HttpExceptionFilter = HttpExceptionFilter_1 = class HttpExceptionFilter {
    logger = new common_1.Logger(HttpExceptionFilter_1.name);
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const request = ctx.getRequest();
        const requestId = request.headers['x-request-id'] || (0, uuid_1.v4)();
        let status;
        let errorCode;
        let message;
        let details;
        if (exception instanceof common_1.HttpException) {
            status = exception.getStatus();
            const exceptionResponse = exception.getResponse();
            if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
                const responseObj = exceptionResponse;
                message = responseObj.message || exception.message;
                details = responseObj.details;
                // 映射常见的HTTP异常到业务错误码
                switch (status) {
                    case common_1.HttpStatus.BAD_REQUEST:
                        errorCode = shared_1.ApiErrorCode.VALIDATION_ERROR;
                        break;
                    case common_1.HttpStatus.UNAUTHORIZED:
                        errorCode = shared_1.ApiErrorCode.UNAUTHORIZED;
                        break;
                    case common_1.HttpStatus.FORBIDDEN:
                        errorCode = shared_1.ApiErrorCode.FORBIDDEN;
                        break;
                    case common_1.HttpStatus.NOT_FOUND:
                        errorCode = shared_1.ApiErrorCode.NOT_FOUND;
                        break;
                    case common_1.HttpStatus.CONFLICT:
                        errorCode = shared_1.ApiErrorCode.CONFLICT;
                        break;
                    case common_1.HttpStatus.TOO_MANY_REQUESTS:
                        errorCode = shared_1.ApiErrorCode.RATE_LIMITED;
                        break;
                    default:
                        errorCode = shared_1.ApiErrorCode.INTERNAL_ERROR;
                }
            }
            else {
                message = exception.message;
                errorCode = shared_1.ApiErrorCode.INTERNAL_ERROR;
            }
        }
        else {
            // 未知异常
            status = common_1.HttpStatus.INTERNAL_SERVER_ERROR;
            errorCode = shared_1.ApiErrorCode.INTERNAL_ERROR;
            message = 'Internal server error';
            // 记录未知异常
            this.logger.error('Unhandled exception:', exception);
        }
        const errorResponse = {
            success: false,
            error: {
                code: errorCode,
                message,
                details,
            },
            meta: {
                requestId,
                timestamp: new Date().toISOString(),
                version: '1.0.0',
            },
        };
        // 记录错误日志
        this.logger.error(`${request.method} ${request.url} - ${status} - ${errorCode}: ${message}`, {
            requestId,
            method: request.method,
            url: request.url,
            statusCode: status,
            errorCode,
            userAgent: request.headers['user-agent'],
        });
        response.status(status).send(errorResponse);
    }
};
exports.HttpExceptionFilter = HttpExceptionFilter;
exports.HttpExceptionFilter = HttpExceptionFilter = HttpExceptionFilter_1 = __decorate([
    (0, common_1.Catch)()
], HttpExceptionFilter);
//# sourceMappingURL=http-exception.filter.js.map