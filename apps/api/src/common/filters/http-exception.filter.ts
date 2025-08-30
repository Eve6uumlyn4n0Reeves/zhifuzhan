import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { ApiErrorResponse, ApiErrorCode } from '@payment-platform/shared';
import { v4 as uuidv4 } from 'uuid';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const requestId = (request.headers['x-request-id'] as string) || uuidv4();

    let status: number;
    let errorCode: string;
    let message: string;
    let details: Record<string, any> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const responseObj = exceptionResponse as any;
        message = responseObj.message || exception.message;
        details = responseObj.details;
        
        // 映射常见的HTTP异常到业务错误码
        switch (status) {
          case HttpStatus.BAD_REQUEST:
            errorCode = ApiErrorCode.VALIDATION_ERROR;
            break;
          case HttpStatus.UNAUTHORIZED:
            errorCode = ApiErrorCode.UNAUTHORIZED;
            break;
          case HttpStatus.FORBIDDEN:
            errorCode = ApiErrorCode.FORBIDDEN;
            break;
          case HttpStatus.NOT_FOUND:
            errorCode = ApiErrorCode.NOT_FOUND;
            break;
          case HttpStatus.CONFLICT:
            errorCode = ApiErrorCode.CONFLICT;
            break;
          case HttpStatus.TOO_MANY_REQUESTS:
            errorCode = ApiErrorCode.RATE_LIMITED;
            break;
          default:
            errorCode = ApiErrorCode.INTERNAL_ERROR;
        }
      } else {
        message = exception.message;
        errorCode = ApiErrorCode.INTERNAL_ERROR;
      }
    } else {
      // 未知异常
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      errorCode = ApiErrorCode.INTERNAL_ERROR;
      message = 'Internal server error';
      
      // 记录未知异常
      this.logger.error('Unhandled exception:', exception);
    }

    const errorResponse: ApiErrorResponse = {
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
    this.logger.error(
      `${request.method} ${request.url} - ${status} - ${errorCode}: ${message}`,
      {
        requestId,
        method: request.method,
        url: request.url,
        statusCode: status,
        errorCode,
        userAgent: request.headers['user-agent'],
      }
    );

    response.status(status).send(errorResponse);
  }
}
