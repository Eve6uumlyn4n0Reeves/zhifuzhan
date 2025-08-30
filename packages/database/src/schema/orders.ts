import { pgTable, uuid, varchar, text, integer, decimal, boolean, timestamp, index, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { products, productVariants } from './products';

// 订单表
export const orders = pgTable('orders', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orderNumber: varchar('order_number', { length: 50 }).unique().notNull(),
  
  // 用户信息
  userId: uuid('user_id').references(() => users.id).notNull(),
  guestEmail: varchar('guest_email', { length: 255 }), // 游客订单邮箱
  
  // 订单状态
  status: varchar('status', { length: 20 }).default('pending'), // pending, confirmed, processing, shipped, delivered, cancelled, refunded
  paymentStatus: varchar('payment_status', { length: 20 }).default('pending'), // pending, paid, failed, refunded, partial_refund
  fulfillmentStatus: varchar('fulfillment_status', { length: 20 }).default('unfulfilled'), // unfulfilled, partial, fulfilled
  
  // 金额信息（整数分）
  subtotalCents: integer('subtotal_cents').notNull(), // 商品小计（分）
  taxAmountCents: integer('tax_amount_cents').default(0), // 税费（分）
  shippingAmountCents: integer('shipping_amount_cents').default(0), // 运费（分）
  discountAmountCents: integer('discount_amount_cents').default(0), // 折扣（分）
  totalAmountCents: integer('total_amount_cents').notNull(), // 总金额（分）
  currency: varchar('currency', { length: 3 }).default('CNY').notNull(), // 货币代码
  
  // 收货地址
  shippingAddress: jsonb('shipping_address'), // JSON格式存储地址信息
  billingAddress: jsonb('billing_address'), // 账单地址
  
  // 订单备注和元数据
  customerNotes: text('customer_notes'), // 客户备注
  adminNotes: text('admin_notes'), // 管理员备注
  metadata: jsonb('metadata').default({}), // 额外元数据
  
  // 优惠券和促销
  couponCode: varchar('coupon_code', { length: 50 }),
  couponDiscount: decimal('coupon_discount', { precision: 10, scale: 2 }).default('0'),
  
  // 时间戳
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  shippedAt: timestamp('shipped_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  createdBy: uuid('created_by').references(() => users.id), // 创建人
  updatedBy: uuid('updated_by').references(() => users.id), // 最后更新人
}, (table) => ({
  orderNumberIdx: index('idx_orders_order_number').on(table.orderNumber),
  orderUserIdx: index('idx_orders_user').on(table.userId),
  orderStatusIdx: index('idx_orders_status').on(table.status),
  paymentStatusIdx: index('idx_orders_payment_status').on(table.paymentStatus),
  orderCreatedAtIdx: index('idx_orders_created_at').on(table.createdAt),
  totalAmountIdx: index('idx_orders_total_amount').on(table.totalAmountCents),
}));

// 订单项表
export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }).notNull(),
  
  // 商品信息
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id), // 可选，如果是变体商品
  
  // 订单时的商品信息快照
  productName: varchar('product_name', { length: 255 }).notNull(),
  productSku: varchar('product_sku', { length: 100 }).notNull(),
  variantName: varchar('variant_name', { length: 255 }),
  
  // 数量和价格
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(), // 单价（分）
  totalPriceCents: integer('total_price_cents').notNull(), // 小计（分）
  
  // 商品属性快照
  productAttributes: jsonb('product_attributes'), // 商品属性快照
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  itemOrderIdx: index('idx_order_items_order').on(table.orderId),
  itemProductIdx: index('idx_order_items_product').on(table.productId),
  itemVariantIdx: index('idx_order_items_variant').on(table.variantId),
}));

// 订单状态历史表定义已迁移至 ./order-history.ts，避免重复定义与索引名冲突

// 购物车表
export const carts = pgTable('carts', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').references(() => users.id), // 可选，游客购物车为null
  sessionId: varchar('session_id', { length: 255 }), // 游客会话ID
  
  // 购物车状态
  status: varchar('status', { length: 20 }).default('active'), // active, abandoned, converted
  
  // 元数据
  metadata: jsonb('metadata').default({}),
  
  // 过期时间
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  cartUserIdx: index('idx_carts_user').on(table.userId),
  cartSessionIdx: index('idx_carts_session').on(table.sessionId),
  cartStatusIdx: index('idx_carts_status').on(table.status),
  expiresAtIdx: index('idx_carts_expires_at').on(table.expiresAt),
}));

// 购物车项表
export const cartItems = pgTable('cart_items', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  cartId: uuid('cart_id').references(() => carts.id, { onDelete: 'cascade' }).notNull(),
  
  productId: uuid('product_id').references(() => products.id).notNull(),
  variantId: uuid('variant_id').references(() => productVariants.id),
  
  quantity: integer('quantity').notNull(),
  
  // 添加时的价格快照
  unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  cartIdx: index('idx_cart_items_cart').on(table.cartId),
  cartProductIdx: index('idx_cart_items_product').on(table.productId),
  cartVariantIdx: index('idx_cart_items_variant').on(table.variantId),
  // 购物车+商品+变体的唯一约束
  cartProductVariantIdx: index('idx_cart_items_unique').on(table.cartId, table.productId, table.variantId),
}));

// 类型定义
export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;
// 状态历史类型从 order-history.ts 导出
export type Cart = typeof carts.$inferSelect;
export type NewCart = typeof carts.$inferInsert;
export type CartItem = typeof cartItems.$inferSelect;
export type NewCartItem = typeof cartItems.$inferInsert;
