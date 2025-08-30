"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.identityAccounts = exports.users = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const drizzle_orm_1 = require("drizzle-orm");
// 用户表 - 与 docs/components/auth-service.md 保持一致
exports.users = (0, pg_core_1.pgTable)('users', {
    id: (0, pg_core_1.uuid)('id').primaryKey().default((0, drizzle_orm_1.sql) `gen_random_uuid()`),
    keycloakId: (0, pg_core_1.varchar)('keycloak_id', { length: 255 }).unique().notNull(),
    username: (0, pg_core_1.varchar)('username', { length: 50 }).unique(),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    emailVerified: (0, pg_core_1.boolean)('email_verified').default(false),
    avatarUrl: (0, pg_core_1.text)('avatar_url'),
    locale: (0, pg_core_1.varchar)('locale', { length: 10 }).default('zh-CN'),
    timezone: (0, pg_core_1.varchar)('timezone', { length: 50 }).default('Asia/Shanghai'),
    status: (0, pg_core_1.varchar)('status', { length: 20 }).default('active'),
    metadata: (0, pg_core_1.jsonb)('metadata').default({}),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
    keycloakIdIdx: (0, pg_core_1.index)('idx_users_keycloak_id').on(table.keycloakId),
    emailIdx: (0, pg_core_1.index)('idx_users_email').on(table.email),
    statusIdx: (0, pg_core_1.index)('idx_users_status').on(table.status),
}));
// 身份关联表
exports.identityAccounts = (0, pg_core_1.pgTable)('identity_accounts', {
    id: (0, pg_core_1.uuid)('id').primaryKey().default((0, drizzle_orm_1.sql) `gen_random_uuid()`),
    userId: (0, pg_core_1.uuid)('user_id').references(() => exports.users.id, { onDelete: 'cascade' }).notNull(),
    provider: (0, pg_core_1.varchar)('provider', { length: 50 }).notNull(), // discord, email, telegram
    providerAccountId: (0, pg_core_1.varchar)('provider_account_id', { length: 255 }).notNull(),
    providerData: (0, pg_core_1.jsonb)('provider_data').default({}),
    isPrimary: (0, pg_core_1.boolean)('is_primary').default(false),
    verifiedAt: (0, pg_core_1.timestamp)('verified_at', { withTimezone: true }),
    createdAt: (0, pg_core_1.timestamp)('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
    providerIdx: (0, pg_core_1.index)('idx_identity_provider').on(table.provider, table.providerAccountId),
    userIdx: (0, pg_core_1.index)('idx_identity_user').on(table.userId),
    // 复合唯一约束
    providerAccountUnique: (0, pg_core_1.index)('uniq_provider_account').on(table.provider, table.providerAccountId),
}));
//# sourceMappingURL=users.js.map