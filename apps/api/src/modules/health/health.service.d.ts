import { Database } from '@payment-platform/database';
export interface HealthCheck {
    status: 'ok' | 'degraded' | 'down';
    checks: Record<string, 'ok' | 'degraded' | 'down'>;
    meta: {
        timestamp: string;
        uptime: number;
        version: string;
    };
}
export interface Metrics {
    uptime: number;
    memory: NodeJS.MemoryUsage;
    cpu: {
        user: number;
        system: number;
    };
    timestamp: string;
}
export declare class HealthService {
    private readonly db;
    constructor(db: Database);
    checkHealth(): Promise<HealthCheck>;
    getMetrics(): Promise<Metrics>;
}
//# sourceMappingURL=health.service.d.ts.map