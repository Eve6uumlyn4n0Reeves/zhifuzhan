import { pgTable, uuid, varchar, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { orders } from './orders';

// 订单状态变更历史表
export const orderStatusHistory = pgTable('order_status_history', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  orderId: uuid('order_id').references(() => orders.id).notNull(),
  
  // 状态变更信息
  fromStatus: varchar('from_status', { length: 50 }), // 原状态（首次创建时为 null）
  toStatus: varchar('to_status', { length: 50 }).notNull(), // 新状态
  
  // 变更原因和备注
  reason: text('reason'), // 变更原因
  notes: text('notes'), // 备注信息
  
  // 操作人信息
  triggeredBy: uuid('triggered_by').references(() => users.id), // 触发人（系统操作时可为 null）
  triggerType: varchar('trigger_type', { length: 20 }).default('manual').notNull(), // manual, system, webhook
  
  // 上下文信息
  metadata: jsonb('metadata'), // 额外的上下文数据
  
  // 时间信息
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  
}, (table) => ({
  // 查询索引
  orderIdx: index('idx_order_status_history_order').on(table.orderId),
  statusIdx: index('idx_order_status_history_status').on(table.toStatus),
  triggeredByIdx: index('idx_order_status_history_triggered_by').on(table.triggeredBy),
  createdAtIdx: index('idx_order_status_history_created_at').on(table.createdAt),
  
  // 复合索引用于查询订单的状态变更历史
  orderTimeIdx: index('idx_order_status_history_order_time').on(table.orderId, table.createdAt),
}));

// 订单操作日志表（更详细的操作记录）
export const orderOperationLogs = pgTable('order_operation_logs', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  orderId: uuid('order_id').references(() => orders.id).notNull(),
  
  // 操作信息
  operation: varchar('operation', { length: 100 }).notNull(), // 操作类型
  operationCategory: varchar('operation_category', { length: 50 }).notNull(), // 操作分类：status, payment, inventory, fulfillment
  
  // 操作详情
  description: text('description'), // 操作描述
  oldValue: jsonb('old_value'), // 操作前的值
  newValue: jsonb('new_value'), // 操作后的值
  
  // 操作人信息
  operatorId: uuid('operator_id').references(() => users.id), // 操作人
  operatorType: varchar('operator_type', { length: 20 }).default('user').notNull(), // user, system, webhook
  operatorIp: varchar('operator_ip', { length: 45 }), // 操作IP
  userAgent: text('user_agent'), // 用户代理
  
  // 请求信息
  requestId: varchar('request_id', { length: 100 }), // 请求ID（用于追踪）
  sessionId: varchar('session_id', { length: 100 }), // 会话ID
  
  // 结果信息
  success: varchar('success', { length: 10 }).default('true').notNull(), // true, false, partial
  errorMessage: text('error_message'), // 错误信息（如果有）
  
  // 业务信息
  businessContext: jsonb('business_context'), // 业务上下文
  sideEffects: jsonb('side_effects'), // 触发的副作用列表
  
  // 时间信息
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  
}, (table) => ({
  // 查询索引
  orderIdx: index('idx_order_operation_logs_order').on(table.orderId),
  operationIdx: index('idx_order_operation_logs_operation').on(table.operation),
  categoryIdx: index('idx_order_operation_logs_category').on(table.operationCategory),
  operatorIdx: index('idx_order_operation_logs_operator').on(table.operatorId),
  successIdx: index('idx_order_operation_logs_success').on(table.success),
  createdAtIdx: index('idx_order_operation_logs_created_at').on(table.createdAt),
  
  // 复合索引
  orderTimeIdx: index('idx_order_operation_logs_order_time').on(table.orderId, table.createdAt),
  operatorTimeIdx: index('idx_order_operation_logs_operator_time').on(table.operatorId, table.createdAt),
  
  // 用于审计查询的索引
  auditIdx: index('idx_order_operation_logs_audit').on(table.operationCategory, table.success, table.createdAt),
}));

// 类型定义
export type OrderStatusHistory = typeof orderStatusHistory.$inferSelect;
export type NewOrderStatusHistory = typeof orderStatusHistory.$inferInsert;
export type OrderOperationLog = typeof orderOperationLogs.$inferSelect;
export type NewOrderOperationLog = typeof orderOperationLogs.$inferInsert;

// 操作类型枚举
export const OrderOperationType = {
  // 状态相关
  STATUS_CHANGE: 'status_change',
  
  // 支付相关
  PAYMENT_CREATED: 'payment_created',
  PAYMENT_COMPLETED: 'payment_completed',
  PAYMENT_FAILED: 'payment_failed',
  PAYMENT_REFUNDED: 'payment_refunded',
  
  // 库存相关
  INVENTORY_LOCKED: 'inventory_locked',
  INVENTORY_DEDUCTED: 'inventory_deducted',
  INVENTORY_RELEASED: 'inventory_released',
  INVENTORY_RESTORED: 'inventory_restored',
  
  // 履约相关
  FULFILLMENT_STARTED: 'fulfillment_started',
  FULFILLMENT_SHIPPED: 'fulfillment_shipped',
  FULFILLMENT_DELIVERED: 'fulfillment_delivered',
  FULFILLMENT_CANCELLED: 'fulfillment_cancelled',
  
  // 其他操作
  ORDER_CREATED: 'order_created',
  ORDER_UPDATED: 'order_updated',
  ORDER_CANCELLED: 'order_cancelled',
  NOTES_ADDED: 'notes_added',
} as const;

export const OperationCategory = {
  STATUS: 'status',
  PAYMENT: 'payment',
  INVENTORY: 'inventory',
  FULFILLMENT: 'fulfillment',
  GENERAL: 'general',
} as const;

export const OperatorType = {
  USER: 'user',
  SYSTEM: 'system',
  WEBHOOK: 'webhook',
  ADMIN: 'admin',
} as const;
