import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Counter, Histogram, register } from 'prom-client';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

function getOrCreateHistogram(name: string, help: string, labelNames: readonly string[], buckets: number[]): Histogram<string> {
    const existing = register.getSingleMetric(name) as Histogram<string> | undefined;
    if (existing) return existing;
    return new Histogram({ name, help, labelNames, buckets });
}

function getOrCreateCounter(name: string, help: string, labelNames: readonly string[]): Counter<string> {
    const existing = register.getSingleMetric(name) as Counter<string> | undefined;
    if (existing) return existing;
    return new Counter({ name, help, labelNames });
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
    private readonly httpDuration = getOrCreateHistogram(
        'http_request_duration_seconds',
        'HTTP request duration in seconds',
        ['method', 'route', 'status'],
        [0.025, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]
    );

    private readonly httpTotal = getOrCreateCounter(
        'http_requests_total',
        'Total number of HTTP requests',
        ['method', 'route', 'status']
    );

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const start = process.hrtime.bigint();
        const request = context.switchToHttp().getRequest<FastifyRequest>();
        const response = context.switchToHttp().getResponse<FastifyReply>();

        const method = (request?.method || 'UNKNOWN').toUpperCase();
        const route = `${context.getClass().name}.${context.getHandler().name}`;

        return next.handle().pipe(
            tap({
                next: () => {
                    const status = String(response?.statusCode || 200);
                    const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
                    this.httpDuration.labels(method, route, status).observe(durationSec);
                    this.httpTotal.labels(method, route, status).inc();
                },
                error: () => {
                    const status = String(response?.statusCode || 500);
                    const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
                    this.httpDuration.labels(method, route, status).observe(durationSec);
                    this.httpTotal.labels(method, route, status).inc();
                },
            }),
        );
    }
}

