-- Fase 12: cupones de regalo (riesgo y cumpleaños) e importación de /products.
-- Escrita a mano a partir de la que generó drizzle-kit: la base de producción ya tiene
-- cupones, así que las columnas nuevas se llenan desde su canje ANTES de volverlas NOT NULL.
-- (Un ADD COLUMN ... NOT NULL directo fallaría con filas existentes.)

-- 1. Columnas nuevas, primero sin NOT NULL.
ALTER TABLE "coupons" ADD COLUMN "client_id" integer;--> statement-breakpoint
ALTER TABLE "coupons" ADD COLUMN "reward_id" integer;--> statement-breakpoint
ALTER TABLE "coupons" ADD COLUMN "origin" varchar(20) DEFAULT 'canje' NOT NULL;--> statement-breakpoint
-- 2. Los cupones que ya existen salieron de un canje: cliente y recompensa vienen de ahí.
UPDATE "coupons" SET "client_id" = r."client_id", "reward_id" = r."reward_id"
  FROM "redemptions" r WHERE r."id" = "coupons"."redemption_id";--> statement-breakpoint
-- 3. Ahora sí, obligatorias.
ALTER TABLE "coupons" ALTER COLUMN "client_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "coupons" ALTER COLUMN "reward_id" SET NOT NULL;--> statement-breakpoint
-- 4. Un cupón de regalo no tiene canje.
ALTER TABLE "coupons" ALTER COLUMN "redemption_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_reward_id_rewards_id_fk" FOREIGN KEY ("reward_id") REFERENCES "public"."rewards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coupons_client_id_idx" ON "coupons" USING btree ("client_id");--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_origin_check" CHECK (origin in ('canje', 'riesgo', 'cumpleanos'));--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_redemption_check" CHECK ((origin = 'canje') = (redemption_id is not null));--> statement-breakpoint
-- 5. Cada producto de fakeapi.dev se importa una sola vez.
CREATE UNIQUE INDEX "rewards_source_product_id_key" ON "rewards" USING btree ("source_product_id");
