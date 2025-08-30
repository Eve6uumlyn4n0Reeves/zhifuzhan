import { pgTable, uuid, varchar, text, timestamp, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

// 幂等键表 - 防止重复操作
export const idempotencyKeys = pgTable('idempotency_keys', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 幂等键信息
  key: varchar('key', { length: 255 }).notNull(), // 幂等键
  scope: varchar('scope', { length: 100 }).notNull(), // 作用域（如 payment, order, refund）
  
  // 请求信息
  requestHash: varchar('request_hash', { length: 64 }).notNull(), // 请求内容的 SHA256 哈希
  requestMethod: varchar('request_method', { length: 10 }).notNull(), // HTTP 方法
  requestPath: varchar('request_path', { length: 500 }).notNull(), // 请求路径
  requestHeaders: jsonb('request_headers'), // 关键请求头
  requestBody: jsonb('request_body'), // 请求体（可选，用于调试）
  
  // 响应信息
  responseStatus: varchar('response_status', { length: 20 }).notNull(), // processing, completed, failed
  responseCode: varchar('response_code', { length: 10 }), // HTTP 状态码
  responseHash: varchar('response_hash', { length: 64 }), // 响应内容的 SHA256 哈希
  responseBody: jsonb('response_body'), // 响应体（成功时存储）
  errorMessage: text('error_message'), // 错误信息（失败时存储）
  
  // 关联信息
  userId: uuid('user_id').references(() => users.id), // 用户ID（如果有）
  resourceId: uuid('resource_id'), // 关联的资源ID（如订单ID、支付ID）
  resourceType: varchar('resource_type', { length: 50 }), // 资源类型
  
  // 时间信息
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), // 过期时间
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  
  // 处理信息
  processingStartedAt: timestamp('processing_started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  
  // 元数据
  metadata: jsonb('metadata'), // 额外的元数据
  
}, (table) => ({
  // 主要索引：幂等键 + 作用域必须唯一
  keyIdx: uniqueIndex('idx_idempotency_keys_key_scope').on(table.key, table.scope),
  
  // 查询索引
  userIdx: index('idx_idempotency_keys_user').on(table.userId),
  statusIdx: index('idx_idempotency_keys_status').on(table.responseStatus),
  resourceIdx: index('idx_idempotency_keys_resource').on(table.resourceType, table.resourceId),
  expiresAtIdx: index('idx_idempotency_keys_expires_at').on(table.expiresAt),
  createdAtIdx: index('idx_idempotency_keys_created_at').on(table.createdAt),
  
  // 清理索引：用于定期清理过期记录
  cleanupIdx: index('idx_idempotency_keys_cleanup').on(table.expiresAt, table.responseStatus),
}));

// 幂等键类型定义
export type IdempotencyKey = typeof idempotencyKeys.$inferSelect;
export type NewIdempotencyKey = typeof idempotencyKeys.$inferInsert;

// 幂等键状态枚举
export const IdempotencyStatus = {
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export type IdempotencyStatusType = typeof IdempotencyStatus[keyof typeof IdempotencyStatus];

// 幂等键作用域枚举
export const IdempotencyScope = {
  PAYMENT: 'payment',
  ORDER: 'order',
  REFUND: 'refund',
  INVENTORY: 'inventory',
  USER_REGISTRATION: 'user_registration',
  PASSWORD_RESET: 'password_reset',
} as const;

export type IdempotencyScopeType = typeof IdempotencyScope[keyof typeof IdempotencyScope];
