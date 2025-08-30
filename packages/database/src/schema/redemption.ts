import { pgTable, uuid, varchar, text, timestamp, integer, boolean, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { products, productVariants } from './products';
import { orders } from './orders';

// 兑换码池表 - 存储加密的兑换码
export const stockCodes = pgTable('stock_codes', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联商品
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id), // 可选，变体商品
  
  // 加密的兑换码
  codeEncrypted: text('code_encrypted').notNull(), // 加密后的兑换码
  codeSalt: varchar('code_salt', { length: 64 }).notNull(), // 加密盐值
  codeHash: varchar('code_hash', { length: 64 }).notNull().unique(), // 兑换码哈希（用于快速查找）
  
  // 状态管理
  status: varchar('status', { length: 20 }).default('available').notNull(), // available, locked, used, expired
  
  // 锁定信息（防止并发使用）
  lockedBy: uuid('locked_by').references(() => users.id), // 锁定用户
  lockedAt: timestamp('locked_at', { withTimezone: true }), // 锁定时间
  lockExpiresAt: timestamp('lock_expires_at', { withTimezone: true }), // 锁定过期时间
  
  // 使用信息
  usedBy: uuid('used_by').references(() => users.id), // 使用用户
  usedAt: timestamp('used_at', { withTimezone: true }), // 使用时间
  orderId: uuid('order_id').references(() => orders.id), // 关联订单
  
  // 批次信息
  batchId: varchar('batch_id', { length: 100 }), // 批次ID
  batchName: varchar('batch_name', { length: 255 }), // 批次名称
  
  // 过期时间
  expiresAt: timestamp('expires_at', { withTimezone: true }), // 兑换码过期时间
  
  // 元数据
  metadata: jsonb('metadata'), // 额外信息（如来源、渠道等）
  
  // 时间戳
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  
}, (table) => ({
  // 核心索引
  codeHashIdx: uniqueIndex('idx_stock_codes_hash').on(table.codeHash),
  productStatusIdx: index('idx_stock_codes_product_status').on(table.productId, table.status),
  variantStatusIdx: index('idx_stock_codes_variant_status').on(table.variantId, table.status),
  
  // 状态查询索引
  statusIdx: index('idx_stock_codes_status').on(table.status),
  availableIdx: index('idx_stock_codes_available').on(table.productId, table.status, table.expiresAt),
  
  // 锁定管理索引
  lockedByIdx: index('idx_stock_codes_locked_by').on(table.lockedBy),
  lockExpiresIdx: index('idx_stock_codes_lock_expires').on(table.lockExpiresAt),
  
  // 使用记录索引
  usedByIdx: index('idx_stock_codes_used_by').on(table.usedBy),
  orderIdx: index('idx_stock_codes_order').on(table.orderId),
  
  // 批次管理索引
  batchIdx: index('idx_stock_codes_batch').on(table.batchId),
  
  // 过期清理索引
  expiresAtIdx: index('idx_stock_codes_expires_at').on(table.expiresAt),
  
  // 复合索引用于高效查询可用兑换码
  availableCodesIdx: index('idx_stock_codes_available_codes').on(
    table.productId, 
    table.status, 
    table.expiresAt,
    table.createdAt
  ),
}));

// 兑换码使用记录表 - 详细的使用轨迹
export const redemptionLogs = pgTable('redemption_logs', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  stockCodeId: uuid('stock_code_id').references(() => stockCodes.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  orderId: uuid('order_id').references(() => orders.id),
  
  // 操作信息
  action: varchar('action', { length: 50 }).notNull(), // lock, unlock, use, expire, cancel
  previousStatus: varchar('previous_status', { length: 20 }), // 之前的状态
  newStatus: varchar('new_status', { length: 20 }).notNull(), // 新状态
  
  // 请求信息（用于风控和调试）
  ipAddress: varchar('ip_address', { length: 45 }), // IPv4/IPv6
  userAgent: text('user_agent'), // 用户代理
  requestId: varchar('request_id', { length: 100 }), // 请求ID
  
  // 业务信息
  reason: text('reason'), // 操作原因
  notes: text('notes'), // 备注
  
  // 风控信息
  riskScore: integer('risk_score'), // 风险评分 0-100
  riskFactors: jsonb('risk_factors'), // 风险因子
  
  // 时间信息
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  
}, (table) => ({
  // 查询索引
  stockCodeIdx: index('idx_redemption_logs_stock_code').on(table.stockCodeId),
  userIdx: index('idx_redemption_logs_user').on(table.userId),
  orderIdx: index('idx_redemption_logs_order').on(table.orderId),
  actionIdx: index('idx_redemption_logs_action').on(table.action),
  createdAtIdx: index('idx_redemption_logs_created_at').on(table.createdAt),
  
  // 风控查询索引
  ipIdx: index('idx_redemption_logs_ip').on(table.ipAddress),
  riskScoreIdx: index('idx_redemption_logs_risk_score').on(table.riskScore),
  
  // 复合索引用于用户行为分析
  userActionIdx: index('idx_redemption_logs_user_action').on(table.userId, table.action, table.createdAt),
}));

// 兑换码批次管理表
export const codeBatches = pgTable('code_batches', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 批次信息
  batchId: varchar('batch_id', { length: 100 }).notNull().unique(), // 批次ID
  name: varchar('name', { length: 255 }).notNull(), // 批次名称
  description: text('description'), // 批次描述
  
  // 关联商品
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id),
  
  // 批次统计
  totalCodes: integer('total_codes').notNull(), // 总兑换码数量
  availableCodes: integer('available_codes').notNull(), // 可用兑换码数量
  usedCodes: integer('used_codes').default(0), // 已使用兑换码数量
  expiredCodes: integer('expired_codes').default(0), // 已过期兑换码数量
  
  // 批次状态
  status: varchar('status', { length: 20 }).default('active').notNull(), // active, inactive, expired
  
  // 时间信息
  expiresAt: timestamp('expires_at', { withTimezone: true }), // 批次过期时间
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  createdBy: uuid('created_by').references(() => users.id), // 创建人
  
  // 元数据
  metadata: jsonb('metadata'), // 批次元数据
  
}, (table) => ({
  batchIdIdx: uniqueIndex('idx_code_batches_batch_id').on(table.batchId),
  productIdx: index('idx_code_batches_product').on(table.productId),
  statusIdx: index('idx_code_batches_status').on(table.status),
  expiresAtIdx: index('idx_code_batches_expires_at').on(table.expiresAt),
  createdByIdx: index('idx_code_batches_created_by').on(table.createdBy),
}));

// 类型定义
export type StockCode = typeof stockCodes.$inferSelect;
export type NewStockCode = typeof stockCodes.$inferInsert;
export type RedemptionLog = typeof redemptionLogs.$inferSelect;
export type NewRedemptionLog = typeof redemptionLogs.$inferInsert;
export type CodeBatch = typeof codeBatches.$inferSelect;
export type NewCodeBatch = typeof codeBatches.$inferInsert;

// 状态枚举
export const StockCodeStatus = {
  AVAILABLE: 'available',
  LOCKED: 'locked',
  USED: 'used',
  EXPIRED: 'expired',
} as const;

export const RedemptionAction = {
  LOCK: 'lock',
  UNLOCK: 'unlock',
  USE: 'use',
  EXPIRE: 'expire',
  CANCEL: 'cancel',
} as const;

export const BatchStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  EXPIRED: 'expired',
} as const;
