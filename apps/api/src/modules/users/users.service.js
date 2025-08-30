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
exports.UsersService = void 0;
const common_1 = require("@nestjs/common");
const drizzle_orm_1 = require("drizzle-orm");
const database_1 = require("@payment-platform/database");
const database_module_1 = require("../database/database.module");
let UsersService = class UsersService {
    db;
    constructor(db) {
        this.db = db;
    }
    async findMany(query) {
        const { page = 1, limit = 20, search, sort } = query;
        const offset = (page - 1) * limit;
        // 构建查询条件
        const conditions = [];
        if (search) {
            conditions.push((0, drizzle_orm_1.like)(database_1.users.username, `%${search}%`), (0, drizzle_orm_1.like)(database_1.users.email, `%${search}%`));
        }
        const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
        // 查询数据
        const [userList, totalResult] = await Promise.all([
            this.db
                .select()
                .from(database_1.users)
                .where(whereClause)
                .limit(limit)
                .offset(offset),
            this.db
                .select({ count: (0, drizzle_orm_1.count)() })
                .from(database_1.users)
                .where(whereClause),
        ]);
        const total = totalResult[0]?.count || 0;
        const totalPages = Math.ceil(total / limit);
        return {
            success: true,
            data: userList,
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1,
            },
            meta: {
                requestId: '', // 这里会被拦截器填充
                timestamp: new Date().toISOString(),
                version: '1.0.0',
            },
        };
    }
    async findById(id) {
        const user = await this.db
            .select()
            .from(database_1.users)
            .where((0, drizzle_orm_1.eq)(database_1.users.id, id))
            .limit(1);
        if (!user[0]) {
            throw new common_1.NotFoundException('User not found');
        }
        return user[0];
    }
    async create(createUserDto) {
        const newUser = {
            username: createUserDto.username,
            email: createUserDto.email,
            keycloakId: createUserDto.keycloakId || `temp-${Date.now()}`, // 临时ID，实际应该从Keycloak获取
        };
        const result = await this.db
            .insert(database_1.users)
            .values(newUser)
            .returning();
        return result[0];
    }
    async update(id, updateUserDto) {
        const result = await this.db
            .update(database_1.users)
            .set({
            ...updateUserDto,
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.eq)(database_1.users.id, id))
            .returning();
        if (!result[0]) {
            throw new common_1.NotFoundException('User not found');
        }
        return result[0];
    }
    async delete(id) {
        const result = await this.db
            .delete(database_1.users)
            .where((0, drizzle_orm_1.eq)(database_1.users.id, id))
            .returning();
        if (!result[0]) {
            throw new common_1.NotFoundException('User not found');
        }
    }
    async findByKeycloakId(keycloakId) {
        const user = await this.db
            .select()
            .from(database_1.users)
            .where((0, drizzle_orm_1.eq)(database_1.users.keycloakId, keycloakId))
            .limit(1);
        return user[0] || null;
    }
};
exports.UsersService = UsersService;
exports.UsersService = UsersService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(database_module_1.DATABASE_CONNECTION)),
    __metadata("design:paramtypes", [Object])
], UsersService);
//# sourceMappingURL=users.service.js.map