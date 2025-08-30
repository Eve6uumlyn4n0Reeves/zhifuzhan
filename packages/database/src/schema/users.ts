import { pgTable, uuid, varchar, boolean, text, jsonb, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// 用户表 - 与 docs/components/auth-service.md 保持一致
export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  keycloakId: varchar('keycloak_id', { length: 255 }).unique().notNull(),
  username: varchar('username', { length: 50 }).unique(),
  email: varchar('email', { length: 255 }),
  emailVerified: boolean('email_verified').default(false),
  avatarUrl: text('avatar_url'),
  locale: varchar('locale', { length: 10 }).default('zh-CN'),
  timezone: varchar('timezone', { length: 50 }).default('Asia/Shanghai'),
  status: varchar('status', { length: 20 }).default('active'),
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  keycloakIdIdx: index('idx_users_keycloak_id_drizzle').on(table.keycloakId),
  usersEmailIdx: index('idx_users_email_drizzle').on(table.email),
  usersStatusIdx: index('idx_users_status_drizzle').on(table.status),
}));

// 身份关联表
export const identityAccounts = pgTable('identity_accounts', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  provider: varchar('provider', { length: 50 }).notNull(), // discord, email, telegram
  providerAccountId: varchar('provider_account_id', { length: 255 }).notNull(),
  providerData: jsonb('provider_data').default({}),
  isPrimary: boolean('is_primary').default(false),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  identityUserIdx: index('idx_identity_accounts_user').on(table.userId),
  // 复合唯一约束
  providerAccountUnique: uniqueIndex('uniq_identity_provider_account').on(table.provider, table.providerAccountId),
}));

// 用户类型定义
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type IdentityAccount = typeof identityAccounts.$inferSelect;
export type NewIdentityAccount = typeof identityAccounts.$inferInsert;
