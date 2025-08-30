"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const platform_fastify_1 = require("@nestjs/platform-fastify");
const common_1 = require("@nestjs/common");
const nestjs_pino_1 = require("nestjs-pino");
const app_module_1 = require("./app.module");
const transform_interceptor_1 = require("./common/interceptors/transform.interceptor");
const http_exception_filter_1 = require("./common/filters/http-exception.filter");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, new platform_fastify_1.FastifyAdapter({
        logger: false, // 使用 pino logger
    }));
    // 使用 pino logger
    app.useLogger(app.get(nestjs_pino_1.Logger));
    // 全局前缀
    app.setGlobalPrefix('api/v1');
    // 全局验证管道
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
            enableImplicitConversion: true,
        },
    }));
    // 全局拦截器
    app.useGlobalInterceptors(new transform_interceptor_1.TransformInterceptor());
    // 全局异常过滤器
    app.useGlobalFilters(new http_exception_filter_1.HttpExceptionFilter());
    // 启用关闭钩子
    app.enableShutdownHooks();
    const port = process.env.PORT || 3001;
    await app.listen(port, '0.0.0.0');
    const logger = app.get(nestjs_pino_1.Logger);
    logger.log(`🚀 API server is running on http://localhost:${port}/api/v1`);
}
bootstrap().catch((error) => {
    console.error('Failed to start application:', error);
    process.exit(1);
});
//# sourceMappingURL=main.js.map