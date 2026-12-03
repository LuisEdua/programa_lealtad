CREATE TABLE "api_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"created_by" integer NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "api_tokens_hash_length_check" CHECK (char_length(token_hash) = 64)
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_type" varchar(20) NOT NULL,
	"actor_id" integer,
	"action" varchar(100) NOT NULL,
	"target" varchar(255),
	"detail" jsonb,
	"ip" "inet",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_actor_type_check" CHECK (actor_type in ('internal', 'portal', 'system', 'api'))
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone" varchar(50),
	"dob" date,
	"level" varchar(10),
	"points" integer DEFAULT 0 NOT NULL,
	"spend_12m" numeric(12, 2) DEFAULT '0' NOT NULL,
	"last_activity_date" date,
	"source_created_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_level_check" CHECK (level is null or level in ('Bronce', 'Plata', 'Oro')),
	CONSTRAINT "clients_points_check" CHECK (points >= 0),
	CONSTRAINT "clients_spend_12m_check" CHECK (spend_12m >= 0)
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" serial PRIMARY KEY NOT NULL,
	"redemption_id" integer NOT NULL,
	"code" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"expires_at" date NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_redemption_id_unique" UNIQUE("redemption_id"),
	CONSTRAINT "coupons_code_unique" UNIQUE("code"),
	CONSTRAINT "coupons_code_check" CHECK (code ~ '^LEAL-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
	CONSTRAINT "coupons_status_check" CHECK (status in ('active', 'used', 'expired', 'cancelled')),
	CONSTRAINT "coupons_used_check" CHECK (status <> 'used' or used_at is not null)
);
--> statement-breakpoint
CREATE TABLE "internal_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"role_id" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "internal_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"account_type" varchar(20) NOT NULL,
	"succeeded" boolean NOT NULL,
	"ip" "inet",
	"blocked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "login_attempts_account_type_check" CHECK (account_type in ('internal', 'portal'))
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" integer PRIMARY KEY NOT NULL,
	"client_id" integer NOT NULL,
	"status" varchar(20) NOT NULL,
	"payment_status" varchar(20) NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"currency" varchar(3),
	"local_date" date NOT NULL,
	"source_created_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" integer PRIMARY KEY NOT NULL,
	"client_id" integer NOT NULL,
	"order_id" integer,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"mxn_amount" numeric(12, 2),
	"status" varchar(20) NOT NULL,
	"local_date" date NOT NULL,
	"source_paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "point_movements" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"client_id" integer NOT NULL,
	"date" date NOT NULL,
	"type" varchar(30) NOT NULL,
	"reference" varchar(60) NOT NULL,
	"points" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "point_movements_type_reference_unique" UNIQUE("type","reference"),
	CONSTRAINT "point_movements_type_sign_check" CHECK ((type in ('pago', 'bono_orden_entregada', 'devolucion') and points > 0)
        or (type in ('reembolso', 'canje') and points < 0))
);
--> statement-breakpoint
CREATE TABLE "portal_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_id" integer NOT NULL,
	"status" varchar(20) DEFAULT 'no_access' NOT NULL,
	"password_hash" varchar(255),
	"must_change_password" boolean DEFAULT true NOT NULL,
	"password_generated_at" timestamp with time zone,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_accounts_client_id_unique" UNIQUE("client_id"),
	CONSTRAINT "portal_accounts_status_check" CHECK (status in ('no_access', 'active')),
	CONSTRAINT "portal_accounts_password_check" CHECK (status = 'no_access' or password_hash is not null),
	CONSTRAINT "portal_accounts_failed_attempts_check" CHECK (failed_attempts >= 0)
);
--> statement-breakpoint
CREATE TABLE "redemptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_id" integer NOT NULL,
	"reward_id" integer NOT NULL,
	"points" integer NOT NULL,
	"status" varchar(20) NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemptions_points_check" CHECK (points > 0),
	CONSTRAINT "redemptions_status_check" CHECK (status in ('pending', 'delivered', 'cancelled', 'coupon_issued')),
	CONSTRAINT "redemptions_cancelled_check" CHECK (status <> 'cancelled' or cancelled_at is not null)
);
--> statement-breakpoint
CREATE TABLE "rewards" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" varchar(20) NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"photo_url" text,
	"points_required" integer NOT NULL,
	"stock" integer,
	"min_level" varchar(10) DEFAULT 'Bronce' NOT NULL,
	"per_client_limit" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"discount_type" varchar(20),
	"discount_value" numeric(12, 2),
	"min_purchase" numeric(12, 2),
	"validity_days" integer,
	"source_product_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rewards_type_check" CHECK (type in ('product', 'discount')),
	CONSTRAINT "rewards_points_required_check" CHECK (points_required > 0),
	CONSTRAINT "rewards_stock_check" CHECK (stock is null or stock >= 0),
	CONSTRAINT "rewards_min_level_check" CHECK (min_level in ('Bronce', 'Plata', 'Oro')),
	CONSTRAINT "rewards_per_client_limit_check" CHECK (per_client_limit is null or per_client_limit > 0),
	CONSTRAINT "rewards_min_purchase_check" CHECK (min_purchase is null or min_purchase >= 0),
	CONSTRAINT "rewards_product_check" CHECK (type <> 'product' or (
        stock is not null and discount_type is null and discount_value is null
        and min_purchase is null and validity_days is null)),
	CONSTRAINT "rewards_discount_check" CHECK (type <> 'discount' or (
        discount_type in ('percentage', 'fixed') and discount_value > 0 and validity_days > 0
        and (discount_type <> 'percentage' or discount_value <= 100)))
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" integer NOT NULL,
	"permission_id" integer NOT NULL,
	"assigned_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_permissions_role_id_permission_id_pk" PRIMARY KEY("role_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" varchar(255),
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"account_type" varchar(20) NOT NULL,
	"account_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_account_type_check" CHECK (account_type in ('internal', 'portal')),
	CONSTRAINT "sessions_id_length_check" CHECK (char_length(id) = 64)
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"source" varchar(20) NOT NULL,
	"started_by" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"requests" integer DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'running' NOT NULL,
	"summary" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_runs_source_check" CHECK (source in ('cron', 'manual')),
	CONSTRAINT "sync_runs_status_check" CHECK (status in ('running', 'success', 'partial', 'failed')),
	CONSTRAINT "sync_runs_requests_check" CHECK (requests >= 0),
	CONSTRAINT "sync_runs_finished_check" CHECK (finished_at is null or finished_at >= started_at)
);
--> statement-breakpoint
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_created_by_internal_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."internal_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_redemption_id_redemptions_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_users" ADD CONSTRAINT "internal_users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_movements" ADD CONSTRAINT "point_movements_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_accounts" ADD CONSTRAINT "portal_accounts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_reward_id_rewards_id_fk" FOREIGN KEY ("reward_id") REFERENCES "public"."rewards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_assigned_by_internal_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."internal_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_started_by_internal_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."internal_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_created_at_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "internal_users_role_id_idx" ON "internal_users" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "login_attempts_email_idx" ON "login_attempts" USING btree ("account_type","email","created_at");--> statement-breakpoint
CREATE INDEX "orders_client_id_idx" ON "orders" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "payments_client_id_idx" ON "payments" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "point_movements_client_id_idx" ON "point_movements" USING btree ("client_id","date");--> statement-breakpoint
CREATE INDEX "redemptions_client_id_idx" ON "redemptions" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "redemptions_reward_id_idx" ON "redemptions" USING btree ("reward_id");--> statement-breakpoint
CREATE INDEX "sessions_account_idx" ON "sessions" USING btree ("account_type","account_id");--> statement-breakpoint
CREATE INDEX "sync_runs_started_at_idx" ON "sync_runs" USING btree ("started_at");