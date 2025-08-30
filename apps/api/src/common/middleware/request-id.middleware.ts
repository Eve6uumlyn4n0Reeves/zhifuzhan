import { Injectable, NestMiddleware } from '@nestjs/common';
import { FastifyRequest, FastifyReply } from 'fastify';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: FastifyRequest, res: FastifyReply, next: () => void) {
    // 如果请求头中没有 x-request-id，则生成一个
    if (!req.headers['x-request-id']) {
      req.headers['x-request-id'] = uuidv4();
    }

    // 在响应头中也添加 request-id
    res.header('x-request-id', req.headers['x-request-id'] as string);

    next();
  }
}
