import { pgTable, uuid, varchar, text, decimal, boolean, timestamp, integer, index, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { orders } from './orders';

// 支付记录表
export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  paymentNumber: varchar('payment_number', { length: 50 }).unique().notNull(),
  
  // 关联信息
  orderId: uuid('order_id').references(() => orders.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  
  // 支付信息
  amountCents: integer('amount_cents').notNull(), // 支付金额（分）
  currency: varchar('currency', { length: 3 }).default('CNY'), // 货币代码
  
  // 支付方式和网关
  paymentMethod: varchar('payment_method', { length: 50 }).notNull(), // alipay, wechat, ltzf, bank_transfer
  paymentGateway: varchar('payment_gateway', { length: 50 }).notNull(), // ltzf, alipay_direct, wechat_direct
  
  // 支付状态
  status: varchar('status', { length: 20 }).default('pending'), // pending, processing, completed, failed, cancelled, refunded
  
  // 第三方支付信息
  gatewayTransactionId: varchar('gateway_transaction_id', { length: 255 }), // 第三方交易ID
  gatewayOrderId: varchar('gateway_order_id', { length: 255 }), // 第三方订单ID
  gatewayResponse: jsonb('gateway_response'), // 第三方响应数据
  
  // 支付链接和二维码
  paymentUrl: text('payment_url'), // 支付链接
  qrCodeUrl: text('qr_code_url'), // 二维码链接
  
  // 手续费
  feeAmountCents: integer('fee_amount_cents').default(0), // 手续费（分）
  feeRate: decimal('fee_rate', { precision: 5, scale: 4 }), // 手续费率
  
  // 时间信息
  expiresAt: timestamp('expires_at', { withTimezone: true }), // 支付过期时间
  paidAt: timestamp('paid_at', { withTimezone: true }), // 支付完成时间
  failedAt: timestamp('failed_at', { withTimezone: true }), // 支付失败时间
  
  // 失败原因
  failureReason: text('failure_reason'),
  failureCode: varchar('failure_code', { length: 50 }),
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  paymentNumberIdx: index('idx_payments_payment_number').on(table.paymentNumber),
  paymentOrderIdx: index('idx_payments_order').on(table.orderId),
  paymentUserIdx: index('idx_payments_user').on(table.userId),
  paymentStatusIdx: index('idx_payments_status').on(table.status),
  gatewayTransactionIdx: index('idx_payments_gateway_transaction').on(table.gatewayTransactionId),
  paymentCreatedAtIdx: index('idx_payments_created_at').on(table.createdAt),
  methodIdx: index('idx_payments_method').on(table.paymentMethod),
}));

// 退款记录表
export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  refundNumber: varchar('refund_number', { length: 50 }).unique().notNull(),
  
  // 关联信息
  paymentId: uuid('payment_id').references(() => payments.id).notNull(),
  orderId: uuid('order_id').references(() => orders.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  
  // 退款信息
  amountCents: integer('amount_cents').notNull(), // 退款金额（分）
  reason: text('reason'), // 退款原因
  
  // 退款状态
  status: varchar('status', { length: 20 }).default('pending'), // pending, processing, completed, failed, cancelled
  
  // 第三方退款信息
  gatewayRefundId: varchar('gateway_refund_id', { length: 255 }), // 第三方退款ID
  gatewayResponse: jsonb('gateway_response'), // 第三方响应数据
  
  // 操作人信息
  processedBy: uuid('processed_by').references(() => users.id), // 处理人
  processedByType: varchar('processed_by_type', { length: 20 }).default('admin'), // admin, system, auto
  
  // 时间信息
  processedAt: timestamp('processed_at', { withTimezone: true }), // 处理时间
  completedAt: timestamp('completed_at', { withTimezone: true }), // 完成时间
  failedAt: timestamp('failed_at', { withTimezone: true }), // 失败时间
  
  // 失败原因
  failureReason: text('failure_reason'),
  failureCode: varchar('failure_code', { length: 50 }),
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  refundNumberIdx: index('idx_refunds_refund_number').on(table.refundNumber),
  refundPaymentIdx: index('idx_refunds_payment').on(table.paymentId),
  refundOrderIdx: index('idx_refunds_order').on(table.orderId),
  refundUserIdx: index('idx_refunds_user').on(table.userId),
  refundStatusIdx: index('idx_refunds_status').on(table.status),
  refundCreatedAtIdx: index('idx_refunds_created_at').on(table.createdAt),
}));

// 支付回调日志表
export const paymentCallbacks = pgTable('payment_callbacks', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 关联信息
  paymentId: uuid('payment_id').references(() => payments.id),
  
  // 回调信息
  gateway: varchar('gateway', { length: 50 }).notNull(), // 支付网关
  callbackType: varchar('callback_type', { length: 50 }).notNull(), // notify, return, webhook
  
  // 请求信息
  requestMethod: varchar('request_method', { length: 10 }).notNull(), // GET, POST
  requestHeaders: jsonb('request_headers'), // 请求头
  requestBody: text('request_body'), // 请求体
  requestQuery: jsonb('request_query'), // 查询参数
  
  // 响应信息
  responseStatus: varchar('response_status', { length: 20 }).notNull(), // success, failed, ignored
  responseBody: text('response_body'), // 响应内容
  
  // 处理信息
  isProcessed: boolean('is_processed').default(false), // 是否已处理
  processedAt: timestamp('processed_at', { withTimezone: true }), // 处理时间
  errorMessage: text('error_message'), // 错误信息
  
  // 验签信息
  signatureValid: boolean('signature_valid'), // 签名是否有效
  
  // 客户端信息
  clientIp: varchar('client_ip', { length: 45 }), // 客户端IP
  userAgent: text('user_agent'), // User-Agent
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  callbackPaymentIdx: index('idx_payment_callbacks_payment').on(table.paymentId),
  gatewayIdx: index('idx_payment_callbacks_gateway').on(table.gateway),
  typeIdx: index('idx_payment_callbacks_type').on(table.callbackType),
  callbackStatusIdx: index('idx_payment_callbacks_status').on(table.responseStatus),
  processedIdx: index('idx_payment_callbacks_processed').on(table.isProcessed),
  callbackCreatedAtIdx: index('idx_payment_callbacks_created_at').on(table.createdAt),
}));

// 支付配置表
export const paymentConfigs = pgTable('payment_configs', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  
  // 配置信息
  gateway: varchar('gateway', { length: 50 }).notNull(), // 支付网关标识
  name: varchar('name', { length: 100 }).notNull(), // 配置名称
  
  // 配置参数
  config: jsonb('config').notNull(), // 配置参数（加密存储敏感信息）
  
  // 状态
  isActive: boolean('is_active').default(true), // 是否启用
  isDefault: boolean('is_default').default(false), // 是否默认
  
  // 支持的支付方式
  supportedMethods: jsonb('supported_methods'), // 支持的支付方式数组
  
  // 费率配置
  feeRate: decimal('fee_rate', { precision: 5, scale: 4 }).default('0'), // 手续费率
  minFee: decimal('min_fee', { precision: 10, scale: 2 }).default('0'), // 最小手续费
  maxFee: decimal('max_fee', { precision: 10, scale: 2 }), // 最大手续费
  
  // 限额配置
  minAmount: decimal('min_amount', { precision: 10, scale: 2 }).default('1'), // 最小金额
  maxAmount: decimal('max_amount', { precision: 10, scale: 2 }), // 最大金额
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  gatewayIdx: index('idx_payment_configs_gateway').on(table.gateway),
  activeIdx: index('idx_payment_configs_active').on(table.isActive),
  defaultIdx: index('idx_payment_configs_default').on(table.isDefault),
}));

// 类型定义
export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
export type Refund = typeof refunds.$inferSelect;
export type NewRefund = typeof refunds.$inferInsert;
export type PaymentCallback = typeof paymentCallbacks.$inferSelect;
export type NewPaymentCallback = typeof paymentCallbacks.$inferInsert;
export type PaymentConfig = typeof paymentConfigs.$inferSelect;
export type NewPaymentConfig = typeof paymentConfigs.$inferInsert;
