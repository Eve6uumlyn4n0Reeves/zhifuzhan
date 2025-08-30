"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthService = void 0;
const common_1 = require("@nestjs/common");
const database_1 = require("@payment-platform/database");
const database_module_1 = require("../database/database.module");
let HealthService = class HealthService {
    db;
    constructor(db) {
        this.db = db;
    }
    async checkHealth() {
        const checks = {};
        // 检查数据库
        try {
            const dbHealthy = await (0, database_1.checkDatabaseHealth)();
            checks.db = dbHealthy ? 'ok' : 'down';
        }
        catch (error) {
            checks.db = 'down';
        }
        // 检查Redis（如果有的话）
        // TODO: 添加Redis健康检查
        // 检查Keycloak（如果有的话）
        // TODO: 添加Keycloak健康检查
        // 确定整体状态
        const hasDown = Object.values(checks).includes('down');
        const hasDegraded = Object.values(checks).includes('degraded');
        let status;
        if (hasDown) {
            status = 'down';
        }
        else if (hasDegraded) {
            status = 'degraded';
        }
        else {
            status = 'ok';
        }
        return {
            status,
            checks,
            meta: {
                timestamp: new Date().toISOString(),
                uptime: process.uptime(),
                version: '1.0.0',
            },
        };
    }
    async getMetrics() {
        const cpuUsage = process.cpuUsage();
        return {
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            cpu: {
                user: cpuUsage.user / 1000000, // 转换为秒
                system: cpuUsage.system / 1000000,
            },
            timestamp: new Date().toISOString(),
        };
    }
};
exports.HealthService = HealthService;
exports.HealthService = HealthService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(database_module_1.DATABASE_CONNECTION)),
    __metadata("design:paramtypes", [Object])
], HealthService);
//# sourceMappingURL=health.service.js.map