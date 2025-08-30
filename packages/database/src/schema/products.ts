import { pgTable, uuid, varchar, text, integer, decimal, boolean, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// 商品分类表
export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: varchar('name', { length: 100 }).notNull(),
  slug: varchar('slug', { length: 100 }).unique().notNull(),
  description: text('description'),
  parentId: uuid('parent_id'),
  sortOrder: integer('sort_order').default(0),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  slugIdx: uniqueIndex('idx_categories_slug').on(table.slug),
  parentIdx: index('idx_categories_parent').on(table.parentId),
  activeIdx: index('idx_categories_active').on(table.isActive),
}));

// 添加外键关系
export const categoriesRelations = {
  parent: categories.parentId,
};

// 商品表
export const products = pgTable('products', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 255 }).unique().notNull(),
  description: text('description'),
  shortDescription: text('short_description'),
  sku: varchar('sku', { length: 100 }).unique().notNull(),
  categoryId: uuid('category_id').references(() => categories.id),
  
  // 价格信息（整数分）
  priceCents: integer('price_cents').notNull(),
  originalPriceCents: integer('original_price_cents'),
  costPriceCents: integer('cost_price_cents'),
  
  // 库存信息
  stockQuantity: integer('stock_quantity').default(0),
  lowStockThreshold: integer('low_stock_threshold').default(10),
  trackInventory: boolean('track_inventory').default(true),
  
  // 商品属性
  weight: decimal('weight', { precision: 8, scale: 3 }), // 重量（kg）
  dimensions: text('dimensions'), // JSON格式存储长宽高
  
  // 状态和设置
  status: varchar('status', { length: 20 }).default('draft'), // draft, active, inactive, archived
  isDigital: boolean('is_digital').default(false),
  isFeatured: boolean('is_featured').default(false),
  
  // SEO和元数据
  metaTitle: varchar('meta_title', { length: 255 }),
  metaDescription: text('meta_description'),
  tags: text('tags'), // JSON数组格式
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  slugIdx: uniqueIndex('idx_products_slug').on(table.slug),
  skuIdx: uniqueIndex('idx_products_sku').on(table.sku),
  categoryIdx: index('idx_products_category').on(table.categoryId),
  productStatusIdx: index('idx_products_status').on(table.status),
  featuredIdx: index('idx_products_featured').on(table.isFeatured),
  priceIdx: index('idx_products_price').on(table.priceCents),
}));

// 商品图片表
export const productImages = pgTable('product_images', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  productId: uuid('product_id').references(() => products.id, { onDelete: 'cascade' }).notNull(),
  url: text('url').notNull(),
  altText: varchar('alt_text', { length: 255 }),
  sortOrder: integer('sort_order').default(0),
  isPrimary: boolean('is_primary').default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  imageProductIdx: index('idx_product_images_product').on(table.productId),
  primaryIdx: index('idx_product_images_primary').on(table.productId, table.isPrimary),
}));

// 商品变体表（用于不同规格的商品）
export const productVariants = pgTable('product_variants', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  productId: uuid('product_id').references(() => products.id, { onDelete: 'cascade' }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  sku: varchar('sku', { length: 100 }).unique().notNull(),
  
  // 变体特定的价格和库存
  priceCents: integer('price_cents').notNull(),
  originalPriceCents: integer('original_price_cents'),
  stockQuantity: integer('stock_quantity').default(0),
  
  // 变体属性（如颜色、尺寸等）
  attributes: text('attributes'), // JSON格式存储属性
  
  // 变体图片
  imageUrl: text('image_url'),
  
  isActive: boolean('is_active').default(true),
  sortOrder: integer('sort_order').default(0),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => ({
  variantProductIdx: index('idx_product_variants_product').on(table.productId),
  skuIdx: uniqueIndex('idx_product_variants_sku').on(table.sku),
  activeIdx: index('idx_product_variants_active').on(table.isActive),
}));

// 类型定义
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductImage = typeof productImages.$inferSelect;
export type NewProductImage = typeof productImages.$inferInsert;
export type ProductVariant = typeof productVariants.$inferSelect;
export type NewProductVariant = typeof productVariants.$inferInsert;
