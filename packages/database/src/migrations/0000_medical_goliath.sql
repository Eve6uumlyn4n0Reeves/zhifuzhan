CREATE TABLE IF NOT EXISTS "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"keycloak_id" varchar(255) NOT NULL,
	"username" varchar(50),
	"email" varchar(255),
	"email_verified" boolean DEFAULT false,
	"avatar_url" text,
	"locale" varchar(10) DEFAULT 'zh-CN',
	"timezone" varchar(50) DEFAULT 'Asia/Shanghai',
	"status" varchar(20) DEFAULT 'active',
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "users_keycloak_id_unique" UNIQUE("keycloak_id"),
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "identity_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" varchar(50) NOT NULL,
	"provider_account_id" varchar(255) NOT NULL,
	"provider_data" jsonb DEFAULT '{}'::jsonb,
	"is_primary" boolean DEFAULT false,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"description" text,
	"parent_id" uuid,
	"sort_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"url" text NOT NULL,
	"alt_text" varchar(255),
	"sort_order" integer DEFAULT 0,
	"is_primary" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"sku" varchar(100) NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"original_price" numeric(10, 2),
	"stock_quantity" integer DEFAULT 0,
	"attributes" text,
	"image_url" text,
	"is_active" boolean DEFAULT true,
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "product_variants_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"short_description" text,
	"sku" varchar(100) NOT NULL,
	"category_id" uuid,
	"price" numeric(10, 2) NOT NULL,
	"original_price" numeric(10, 2),
	"cost_price" numeric(10, 2),
	"stock_quantity" integer DEFAULT 0,
	"low_stock_threshold" integer DEFAULT 10,
	"track_inventory" boolean DEFAULT true,
	"weight" numeric(8, 3),
	"dimensions" text,
	"status" varchar(20) DEFAULT 'draft',
	"is_digital" boolean DEFAULT false,
	"is_featured" boolean DEFAULT false,
	"meta_title" varchar(255),
	"meta_description" text,
	"tags" text,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "products_slug_unique" UNIQUE("slug"),
	CONSTRAINT "products_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"session_id" varchar(255),
	"status" varchar(20) DEFAULT 'active',
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"product_name" varchar(255) NOT NULL,
	"product_sku" varchar(100) NOT NULL,
	"variant_name" varchar(255),
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"total_price" numeric(10, 2) NOT NULL,
	"product_attributes" jsonb,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "order_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"from_status" varchar(20),
	"to_status" varchar(20) NOT NULL,
	"reason" text,
	"notes" text,
	"changed_by" uuid,
	"changed_by_type" varchar(20) DEFAULT 'user',
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_number" varchar(50) NOT NULL,
	"user_id" uuid NOT NULL,
	"guest_email" varchar(255),
	"status" varchar(20) DEFAULT 'pending',
	"payment_status" varchar(20) DEFAULT 'pending',
	"fulfillment_status" varchar(20) DEFAULT 'unfulfilled',
	"subtotal" numeric(10, 2) NOT NULL,
	"tax_amount" numeric(10, 2) DEFAULT '0',
	"shipping_amount" numeric(10, 2) DEFAULT '0',
	"discount_amount" numeric(10, 2) DEFAULT '0',
	"total_amount" numeric(10, 2) NOT NULL,
	"shipping_address" jsonb,
	"billing_address" jsonb,
	"customer_notes" text,
	"admin_notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"coupon_code" varchar(50),
	"coupon_discount" numeric(10, 2) DEFAULT '0',
	"confirmed_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_callbacks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid,
	"gateway" varchar(50) NOT NULL,
	"callback_type" varchar(50) NOT NULL,
	"request_method" varchar(10) NOT NULL,
	"request_headers" jsonb,
	"request_body" text,
	"request_query" jsonb,
	"response_status" varchar(20) NOT NULL,
	"response_body" text,
	"is_processed" boolean DEFAULT false,
	"processed_at" timestamp with time zone,
	"error_message" text,
	"signature_valid" boolean,
	"client_ip" varchar(45),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gateway" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"config" jsonb NOT NULL,
	"is_active" boolean DEFAULT true,
	"is_default" boolean DEFAULT false,
	"supported_methods" jsonb,
	"fee_rate" numeric(5, 4) DEFAULT '0',
	"min_fee" numeric(10, 2) DEFAULT '0',
	"max_fee" numeric(10, 2),
	"min_amount" numeric(10, 2) DEFAULT '1',
	"max_amount" numeric(10, 2),
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_number" varchar(50) NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'CNY',
	"payment_method" varchar(50) NOT NULL,
	"payment_gateway" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'pending',
	"gateway_transaction_id" varchar(255),
	"gateway_order_id" varchar(255),
	"gateway_response" jsonb,
	"payment_url" text,
	"qr_code_url" text,
	"fee_amount" numeric(10, 2) DEFAULT '0',
	"fee_rate" numeric(5, 4),
	"expires_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"failure_reason" text,
	"failure_code" varchar(50),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "payments_payment_number_unique" UNIQUE("payment_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"refund_number" varchar(50) NOT NULL,
	"payment_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"reason" text,
	"status" varchar(20) DEFAULT 'pending',
	"gateway_refund_id" varchar(255),
	"gateway_response" jsonb,
	"processed_by" uuid,
	"processed_by_type" varchar(20) DEFAULT 'admin',
	"processed_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"failure_reason" text,
	"failure_code" varchar(50),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "refunds_refund_number_unique" UNIQUE("refund_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_audit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audit_id" uuid NOT NULL,
	"inventory_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"system_quantity" integer NOT NULL,
	"actual_quantity" integer,
	"discrepancy" integer,
	"status" varchar(20) DEFAULT 'pending',
	"counted_by" uuid,
	"counted_at" timestamp with time zone,
	"adjusted_by" uuid,
	"adjusted_at" timestamp with time zone,
	"adjustment_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audit_number" varchar(50) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"location" varchar(100),
	"warehouse_id" uuid,
	"status" varchar(20) DEFAULT 'draft',
	"scheduled_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"assigned_to" uuid,
	"total_items" integer DEFAULT 0,
	"completed_items" integer DEFAULT 0,
	"discrepancy_items" integer DEFAULT 0,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "inventory_audits_audit_number_unique" UNIQUE("audit_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"available_quantity" integer DEFAULT 0,
	"reserved_quantity" integer DEFAULT 0,
	"total_quantity" integer DEFAULT 0,
	"low_stock_threshold" integer DEFAULT 10,
	"out_of_stock_threshold" integer DEFAULT 0,
	"status" varchar(20) DEFAULT 'in_stock',
	"average_cost" numeric(10, 2),
	"last_cost" numeric(10, 2),
	"location" varchar(100),
	"warehouse_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inventory_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"quantity" integer NOT NULL,
	"reserved_for" varchar(50) NOT NULL,
	"reference_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'active',
	"expires_at" timestamp with time zone NOT NULL,
	"released_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	"reason" text,
	"notes" text,
	"created_by" uuid,
	"released_by" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inventory_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"type" varchar(20) NOT NULL,
	"quantity" integer NOT NULL,
	"before_quantity" integer NOT NULL,
	"after_quantity" integer NOT NULL,
	"reference_type" varchar(50),
	"reference_id" uuid,
	"unit_cost" numeric(10, 2),
	"total_cost" numeric(10, 2),
	"reason" text,
	"notes" text,
	"operated_by" uuid,
	"operated_by_type" varchar(20) DEFAULT 'user',
	"batch_number" varchar(100),
	"expiry_date" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_users_keycloak_id_drizzle" ON "users" ("keycloak_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_users_email_drizzle" ON "users" ("email");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_users_status_drizzle" ON "users" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_identity_accounts_user" ON "identity_accounts" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_identity_provider_account" ON "identity_accounts" ("provider","provider_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_categories_slug" ON "categories" ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_categories_parent" ON "categories" ("parent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_categories_active" ON "categories" ("is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_images_product" ON "product_images" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_images_primary" ON "product_images" ("product_id","is_primary");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_variants_product" ON "product_variants" ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_product_variants_sku" ON "product_variants" ("sku");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_variants_active" ON "product_variants" ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_products_slug" ON "products" ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_products_sku" ON "products" ("sku");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_category" ON "products" ("category_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_status" ON "products" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_featured" ON "products" ("is_featured");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_price" ON "products" ("price");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_cart" ON "cart_items" ("cart_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_product" ON "cart_items" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_variant" ON "cart_items" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_unique" ON "cart_items" ("cart_id","product_id","variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carts_user" ON "carts" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carts_session" ON "carts" ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carts_status" ON "carts" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_carts_expires_at" ON "carts" ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_order" ON "order_items" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_product" ON "order_items" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_items_variant" ON "order_items" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_status_history_order" ON "order_status_history" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_status_history_status" ON "order_status_history" ("to_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_order_status_history_created_at" ON "order_status_history" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_order_number" ON "orders" ("order_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_user" ON "orders" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_status" ON "orders" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_payment_status" ON "orders" ("payment_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_created_at" ON "orders" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_orders_total_amount" ON "orders" ("total_amount");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_payment" ON "payment_callbacks" ("payment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_gateway" ON "payment_callbacks" ("gateway");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_type" ON "payment_callbacks" ("callback_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_status" ON "payment_callbacks" ("response_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_processed" ON "payment_callbacks" ("is_processed");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_callbacks_created_at" ON "payment_callbacks" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_configs_gateway" ON "payment_configs" ("gateway");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_configs_active" ON "payment_configs" ("is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_configs_default" ON "payment_configs" ("is_default");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_payment_number" ON "payments" ("payment_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_order" ON "payments" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_user" ON "payments" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_status" ON "payments" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_gateway_transaction" ON "payments" ("gateway_transaction_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_created_at" ON "payments" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_method" ON "payments" ("payment_method");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_refund_number" ON "refunds" ("refund_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_payment" ON "refunds" ("payment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_order" ON "refunds" ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_user" ON "refunds" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_status" ON "refunds" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_created_at" ON "refunds" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_audit" ON "inventory_audit_items" ("audit_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_inventory_item" ON "inventory_audit_items" ("inventory_item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_product" ON "inventory_audit_items" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_variant" ON "inventory_audit_items" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_status" ON "inventory_audit_items" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audit_items_counted_by" ON "inventory_audit_items" ("counted_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_audit_number" ON "inventory_audits" ("audit_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_status" ON "inventory_audits" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_created_by" ON "inventory_audits" ("created_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_assigned_to" ON "inventory_audits" ("assigned_to");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_scheduled_at" ON "inventory_audits" ("scheduled_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_audits_created_at" ON "inventory_audits" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_items_product" ON "inventory_items" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_items_variant" ON "inventory_items" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_items_status" ON "inventory_items" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_items_location" ON "inventory_items" ("location");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_items_unique" ON "inventory_items" ("product_id","variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_item" ON "inventory_reservations" ("inventory_item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_product" ON "inventory_reservations" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_variant" ON "inventory_reservations" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_status" ON "inventory_reservations" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_reference" ON "inventory_reservations" ("reserved_for","reference_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_expires_at" ON "inventory_reservations" ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_reservations_created_at" ON "inventory_reservations" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_item" ON "inventory_transactions" ("inventory_item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_product" ON "inventory_transactions" ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_variant" ON "inventory_transactions" ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_type" ON "inventory_transactions" ("type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_reference" ON "inventory_transactions" ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_operated_by" ON "inventory_transactions" ("operated_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_created_at" ON "inventory_transactions" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_transactions_batch" ON "inventory_transactions" ("batch_number");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "identity_accounts" ADD CONSTRAINT "identity_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payment_callbacks" ADD CONSTRAINT "payment_callbacks_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "refunds" ADD CONSTRAINT "refunds_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "refunds" ADD CONSTRAINT "refunds_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_audit_id_inventory_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "inventory_audits"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_counted_by_users_id_fk" FOREIGN KEY ("counted_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audit_items" ADD CONSTRAINT "inventory_audit_items_adjusted_by_users_id_fk" FOREIGN KEY ("adjusted_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audits" ADD CONSTRAINT "inventory_audits_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_audits" ADD CONSTRAINT "inventory_audits_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_released_by_users_id_fk" FOREIGN KEY ("released_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_operated_by_users_id_fk" FOREIGN KEY ("operated_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
