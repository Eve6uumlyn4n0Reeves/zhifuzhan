import { pgTable, uuid, varchar, text, integer, decimal, boolean, timestamp, index, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { products, productVariants } from './products';
import { users } from './users';
import { orders } from './orders';

// 库存记录表
export const inventoryItems = pgTable('inventory_items', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 商品信息
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id), // 可选，变体商品
  
  // 库存数量
  availableQuantity: integer('available_quantity').default(0), // 可用库存
  reservedQuantity: integer('reserved_quantity').default(0), // 预占库存
  totalQuantity: integer('total_quantity').default(0), // 总库存
  
  // 库存阈值
  lowStockThreshold: integer('low_stock_threshold').default(10), // 低库存阈值
  outOfStockThreshold: integer('out_of_stock_threshold').default(0), // 缺货阈值
  
  // 库存状态
  status: varchar('status', { length: 20 }).default('in_stock'), // in_stock, low_stock, out_of_stock
  
  // 成本信息
  averageCost: decimal('average_cost', { precision: 10, scale: 2 }), // 平均成本
  lastCost: decimal('last_cost', { precision: 10, scale: 2 }), // 最新成本
  
  // 库存位置（仓库、货架等）
  location: varchar('location', { length: 100 }), // 库存位置
  warehouseId: uuid('warehouse_id'), // 仓库ID（预留）
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  inventoryProductIdx: index('idx_inventory_items_product').on(table.productId),
  inventoryVariantIdx: index('idx_inventory_items_variant').on(table.variantId),
  inventoryStatusIdx: index('idx_inventory_items_status').on(table.status),
  locationIdx: index('idx_inventory_items_location').on(table.location),
  // 商品+变体的唯一约束
  productVariantIdx: index('idx_inventory_items_unique').on(table.productId, table.variantId),
}));

// 库存变动记录表
export const inventoryTransactions = pgTable('inventory_transactions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  inventoryItemId: uuid('inventory_item_id').references(() => inventoryItems.id).notNull(),
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id),
  
  // 变动信息
  type: varchar('type', { length: 20 }).notNull(), // in, out, reserve, release, adjust, transfer
  quantity: integer('quantity').notNull(), // 变动数量（正数为增加，负数为减少）
  
  // 变动前后的库存快照
  beforeQuantity: integer('before_quantity').notNull(), // 变动前数量
  afterQuantity: integer('after_quantity').notNull(), // 变动后数量
  
  // 关联业务
  referenceType: varchar('reference_type', { length: 50 }), // order, purchase, adjustment, transfer
  referenceId: uuid('reference_id'), // 关联业务ID
  
  // 成本信息
  unitCost: decimal('unit_cost', { precision: 10, scale: 2 }), // 单位成本
  totalCost: decimal('total_cost', { precision: 10, scale: 2 }), // 总成本
  
  // 操作信息
  reason: text('reason'), // 变动原因
  notes: text('notes'), // 备注
  
  // 操作人
  operatedBy: uuid('operated_by').references(() => users.id), // 操作人
  operatedByType: varchar('operated_by_type', { length: 20 }).default('user'), // user, admin, system
  
  // 批次信息（可选）
  batchNumber: varchar('batch_number', { length: 100 }), // 批次号
  expiryDate: timestamp('expiry_date', { withTimezone: true }), // 过期时间
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  inventoryItemIdx: index('idx_inventory_transactions_item').on(table.inventoryItemId),
  transactionProductIdx: index('idx_inventory_transactions_product').on(table.productId),
  transactionVariantIdx: index('idx_inventory_transactions_variant').on(table.variantId),
  typeIdx: index('idx_inventory_transactions_type').on(table.type),
  transactionReferenceIdx: index('idx_inventory_transactions_reference').on(table.referenceType, table.referenceId),
  operatedByIdx: index('idx_inventory_transactions_operated_by').on(table.operatedBy),
  transactionCreatedAtIdx: index('idx_inventory_transactions_created_at').on(table.createdAt),
  batchIdx: index('idx_inventory_transactions_batch').on(table.batchNumber),
}));

// 库存预占记录表
export const inventoryReservations = pgTable('inventory_reservations', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  inventoryItemId: uuid('inventory_item_id').references(() => inventoryItems.id).notNull(),
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id),
  
  // 预占信息
  quantity: integer('quantity').notNull(), // 预占数量
  reservedFor: varchar('reserved_for', { length: 50 }).notNull(), // 预占用途：order, cart, promotion
  referenceId: uuid('reference_id').notNull(), // 关联ID（订单ID、购物车ID等）
  
  // 状态
  status: varchar('status', { length: 20 }).default('active'), // active, released, expired, consumed
  
  // 时间信息
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), // 预占过期时间
  releasedAt: timestamp('released_at', { withTimezone: true }), // 释放时间
  consumedAt: timestamp('consumed_at', { withTimezone: true }), // 消费时间
  
  // 操作信息
  reason: text('reason'), // 预占原因
  notes: text('notes'), // 备注
  
  // 操作人
  createdBy: uuid('created_by').references(() => users.id), // 创建人
  releasedBy: uuid('released_by').references(() => users.id), // 释放人
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  reservationInventoryItemIdx: index('idx_inventory_reservations_item').on(table.inventoryItemId),
  reservationProductIdx: index('idx_inventory_reservations_product').on(table.productId),
  reservationVariantIdx: index('idx_inventory_reservations_variant').on(table.variantId),
  reservationStatusIdx: index('idx_inventory_reservations_status').on(table.status),
  reservationReferenceIdx: index('idx_inventory_reservations_reference').on(table.reservedFor, table.referenceId),
  expiresAtIdx: index('idx_inventory_reservations_expires_at').on(table.expiresAt),
  reservationCreatedAtIdx: index('idx_inventory_reservations_created_at').on(table.createdAt),
}));

// 库存盘点表
export const inventoryAudits = pgTable('inventory_audits', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 盘点信息
  auditNumber: varchar('audit_number', { length: 50 }).unique().notNull(), // 盘点单号
  title: varchar('title', { length: 255 }).notNull(), // 盘点标题
  description: text('description'), // 盘点描述
  
  // 盘点范围
  location: varchar('location', { length: 100 }), // 盘点位置
  warehouseId: uuid('warehouse_id'), // 仓库ID
  
  // 盘点状态
  status: varchar('status', { length: 20 }).default('draft'), // draft, in_progress, completed, cancelled
  
  // 盘点时间
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }), // 计划盘点时间
  startedAt: timestamp('started_at', { withTimezone: true }), // 开始时间
  completedAt: timestamp('completed_at', { withTimezone: true }), // 完成时间
  
  // 操作人
  createdBy: uuid('created_by').references(() => users.id).notNull(), // 创建人
  assignedTo: uuid('assigned_to').references(() => users.id), // 分配给
  
  // 盘点结果统计
  totalItems: integer('total_items').default(0), // 盘点商品总数
  completedItems: integer('completed_items').default(0), // 已盘点商品数
  discrepancyItems: integer('discrepancy_items').default(0), // 有差异的商品数
  
  // 备注
  notes: text('notes'),
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  auditNumberIdx: index('idx_inventory_audits_audit_number').on(table.auditNumber),
  auditStatusIdx: index('idx_inventory_audits_status').on(table.status),
  createdByIdx: index('idx_inventory_audits_created_by').on(table.createdBy),
  assignedToIdx: index('idx_inventory_audits_assigned_to').on(table.assignedTo),
  scheduledAtIdx: index('idx_inventory_audits_scheduled_at').on(table.scheduledAt),
  auditCreatedAtIdx: index('idx_inventory_audits_created_at').on(table.createdAt),
}));

// 库存盘点明细表
export const inventoryAuditItems = pgTable('inventory_audit_items', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  auditId: uuid('audit_id').references(() => inventoryAudits.id, { onDelete: 'cascade' }).notNull(),
  inventoryItemId: uuid('inventory_item_id').references(() => inventoryItems.id).notNull(),
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id),
  
  // 盘点数据
  systemQuantity: integer('system_quantity').notNull(), // 系统库存数量
  actualQuantity: integer('actual_quantity'), // 实际盘点数量
  discrepancy: integer('discrepancy'), // 差异数量
  
  // 盘点状态
  status: varchar('status', { length: 20 }).default('pending'), // pending, counted, adjusted, skipped
  
  // 盘点信息
  countedBy: uuid('counted_by').references(() => users.id), // 盘点人
  countedAt: timestamp('counted_at', { withTimezone: true }), // 盘点时间
  
  // 调整信息
  adjustedBy: uuid('adjusted_by').references(() => users.id), // 调整人
  adjustedAt: timestamp('adjusted_at', { withTimezone: true }), // 调整时间
  adjustmentReason: text('adjustment_reason'), // 调整原因
  
  // 备注
  notes: text('notes'),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  auditIdx: index('idx_inventory_audit_items_audit').on(table.auditId),
  auditItemInventoryItemIdx: index('idx_inventory_audit_items_inventory_item').on(table.inventoryItemId),
  auditItemProductIdx: index('idx_inventory_audit_items_product').on(table.productId),
  auditItemVariantIdx: index('idx_inventory_audit_items_variant').on(table.variantId),
  auditItemStatusIdx: index('idx_inventory_audit_items_status').on(table.status),
  countedByIdx: index('idx_inventory_audit_items_counted_by').on(table.countedBy),
}));

// 类型定义
export type InventoryItem = typeof inventoryItems.$inferSelect;
export type NewInventoryItem = typeof inventoryItems.$inferInsert;
export type InventoryTransaction = typeof inventoryTransactions.$inferSelect;
export type NewInventoryTransaction = typeof inventoryTransactions.$inferInsert;
export type InventoryReservation = typeof inventoryReservations.$inferSelect;
export type NewInventoryReservation = typeof inventoryReservations.$inferInsert;
export type InventoryAudit = typeof inventoryAudits.$inferSelect;
export type NewInventoryAudit = typeof inventoryAudits.$inferInsert;
export type InventoryAuditItem = typeof inventoryAuditItems.$inferSelect;
export type NewInventoryAuditItem = typeof inventoryAuditItems.$inferInsert;
