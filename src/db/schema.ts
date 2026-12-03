/**
 * Esquema de la base de datos (tablas de Drizzle).
 *
 * Debe coincidir con docs/schema.dbml. Si cambias algo aquí, actualiza ese
 * archivo y docs/DECISIONES.md, y genera una migración con `npm run db:generate`.
 *
 * Convenciones:
 * - Las restricciones CHECK se escriben en SQL simple dentro de `check(...)`.
 *   Son la última defensa: aunque el código tenga un error, la base no acepta
 *   datos imposibles (por ejemplo, un stock negativo).
 * - En las tablas de la fuente (clients, orders, payments) el `id` es el de
 *   fakeapi.dev, por eso es `integer` y no `serial`.
 *
 * Importante: este archivo solo importa librerías (sin alias "@/"), porque
 * también lo usa el seed, que corre directamente con Node.
 */
import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

// Atajos para no repetir las mismas columnas de fecha en cada tabla.
const creadoEn = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const actualizadoEn = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()); // Drizzle la actualiza en cada UPDATE

// Dinero: hasta 9,999,999,999.99 con 2 decimales. Drizzle lo entrega como string
// para no perder precisión (los float no representan bien los centavos).
const dinero = (nombre: string) => numeric(nombre, { precision: 12, scale: 2 });

// ───────────── Acceso y seguridad ─────────────

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  description: varchar("description", { length: 255 }),
  isSystem: boolean("is_system").notNull().default(false), // creado por el seed
  createdAt: creadoEn(),
  updatedAt: actualizadoEn(),
});

export const internalUsers = pgTable(
  "internal_users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    name: varchar("name", { length: 255 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id),
    isActive: boolean("is_active").notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [index("internal_users_role_id_idx").on(t.roleId)],
);

// Los permisos NO son una tabla: son la lista fija de src/modules/permisos/catalogo.ts.
// Aquí solo se guarda qué permisos (por nombre) tiene cada rol. El código valida que el
// nombre exista en la lista al guardar, y al leer ignora cualquiera que ya no esté.
export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }), // borrar un rol borra sus permisos
    permission: varchar("permission", { length: 50 }).notNull(), // ej. "ver_resumen"
    assignedBy: integer("assigned_by").references(() => internalUsers.id),
    createdAt: creadoEn(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permission] })],
);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 en hex (64 caracteres) del token de la cookie. El token en sí nunca se guarda.
    id: varchar("id", { length: 64 }).primaryKey(),
    accountType: varchar("account_type", { length: 20 }).notNull(),
    // internal_users.id o portal_accounts.id, según account_type (por eso no lleva FK).
    accountId: integer("account_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: creadoEn(),
  },
  (t) => [
    check("sessions_account_type_check", sql`account_type in ('internal', 'portal')`),
    check("sessions_id_length_check", sql`char_length(id) = 64`),
    index("sessions_account_idx").on(t.accountType, t.accountId),
  ],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    accountType: varchar("account_type", { length: 20 }).notNull(),
    succeeded: boolean("succeeded").notNull(),
    ip: inet("ip"),
    blockedUntil: timestamp("blocked_until", { withTimezone: true }),
    createdAt: creadoEn(),
  },
  (t) => [
    check("login_attempts_account_type_check", sql`account_type in ('internal', 'portal')`),
    index("login_attempts_email_idx").on(t.accountType, t.email, t.createdAt),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorType: varchar("actor_type", { length: 20 }).notNull(),
    actorId: integer("actor_id"),
    action: varchar("action", { length: 100 }).notNull(),
    target: varchar("target", { length: 255 }),
    detail: jsonb("detail"),
    ip: inet("ip"),
    createdAt: creadoEn(),
  },
  (t) => [
    check("audit_log_actor_type_check", sql`actor_type in ('internal', 'portal', 'system', 'api')`),
    index("audit_log_created_at_idx").on(t.createdAt),
  ],
);

export const apiTokens = pgTable(
  "api_tokens",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(), // SHA-256 en hex
    createdBy: integer("created_by")
      .notNull()
      .references(() => internalUsers.id),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: creadoEn(),
  },
  () => [check("api_tokens_hash_length_check", sql`char_length(token_hash) = 64`)],
);

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    source: varchar("source", { length: 20 }).notNull(), // quién la disparó
    startedBy: integer("started_by").references(() => internalUsers.id), // null si fue el cron
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    requests: integer("requests").notNull().default(0),
    status: varchar("status", { length: 20 }).notNull().default("running"),
    summary: jsonb("summary"),
    createdAt: creadoEn(),
  },
  (t) => [
    check("sync_runs_source_check", sql`source in ('cron', 'manual')`),
    check("sync_runs_status_check", sql`status in ('running', 'success', 'partial', 'failed')`),
    check("sync_runs_requests_check", sql`requests >= 0`),
    check("sync_runs_finished_check", sql`finished_at is null or finished_at >= started_at`),
    index("sync_runs_started_at_idx").on(t.startedAt),
    // Candado: como mucho UNA fila con status = 'running'. Si el cron y el botón
    // manual arrancan a la vez, el segundo INSERT falla y no se corren dos sincronizaciones.
    uniqueIndex("sync_runs_una_en_curso").on(t.status).where(sql`status = 'running'`),
  ],
);

// ───────────── Datos de la fuente (fakeapi.dev) ─────────────
// Sin CHECK sobre los estados: la fuente puede traer valores fuera de lo
// documentado ("cualquier otro estado no genera puntos"), y no queremos que
// la sincronización falle por eso. La validación se hace en el código (Zod).

export const clients = pgTable(
  "clients",
  {
    id: integer("id").primaryKey(), // id de /users
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 50 }),
    dob: date("dob"), // primeros 10 caracteres del dob, sin convertir zona horaria
    // Cachés calculadas por el motor de puntos después de cada sincronización:
    level: varchar("level", { length: 10 }),
    points: integer("points").notNull().default(0), // puntos ganados (sin restar canjes)
    spend12m: dinero("spend_12m").notNull().default("0"),
    lastActivityDate: date("last_activity_date"),
    sourceCreatedAt: timestamp("source_created_at", { withTimezone: true }).notNull(),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  () => [
    check("clients_level_check", sql`level is null or level in ('Bronce', 'Plata', 'Oro')`),
    check("clients_points_check", sql`points >= 0`),
    check("clients_spend_12m_check", sql`spend_12m >= 0`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: integer("id").primaryKey(), // id de /orders
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    status: varchar("status", { length: 20 }).notNull(),
    paymentStatus: varchar("payment_status", { length: 20 }).notNull(),
    total: dinero("total").notNull(),
    currency: varchar("currency", { length: 3 }),
    localDate: date("local_date").notNull(), // created_at convertido a UTC−6
    sourceCreatedAt: timestamp("source_created_at", { withTimezone: true }).notNull(),
    createdAt: creadoEn(),
  },
  (t) => [index("orders_client_id_idx").on(t.clientId)],
);

export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey(), // id de /payments
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    // La fuente trae order_id que no existen; en ese caso se guarda null.
    orderId: integer("order_id").references(() => orders.id),
    amount: dinero("amount").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    mxnAmount: dinero("mxn_amount"), // null si la moneda no está soportada
    status: varchar("status", { length: 20 }).notNull(),
    localDate: date("local_date").notNull(), // paid_at (o created_at) convertido a UTC−6
    sourcePaidAt: timestamp("source_paid_at", { withTimezone: true }),
    createdAt: creadoEn(),
  },
  (t) => [index("payments_client_id_idx").on(t.clientId)],
);

// ───────────── Lealtad ─────────────

/** Tipos de movimiento de puntos. Salen tal cual en /api/fidelizacion/clientes/{id}. */
export const TIPOS_MOVIMIENTO = [
  "pago",
  "reembolso",
  "bono_orden_entregada",
  "canje",
  "devolucion",
] as const;

export const pointMovements = pgTable(
  "point_movements",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    date: date("date").notNull(),
    type: varchar("type", { length: 30 }).notNull(),
    reference: varchar("reference", { length: 60 }).notNull(), // "pago:3220", "orden:3047", "canje:18"
    points: integer("points").notNull(),
    createdAt: creadoEn(),
  },
  (t) => [
    // Clave de la idempotencia: el mismo hecho (tipo + referencia) solo puede registrarse una vez.
    unique("point_movements_type_reference_unique").on(t.type, t.reference),
    // El signo depende del tipo, y nunca se guarda un movimiento de 0 puntos.
    check(
      "point_movements_type_sign_check",
      sql`(type in ('pago', 'bono_orden_entregada', 'devolucion') and points > 0)
        or (type in ('reembolso', 'canje') and points < 0)`,
    ),
    index("point_movements_client_id_idx").on(t.clientId, t.date),
  ],
);

// ───────────── Portal y recompensas ─────────────

export const portalAccounts = pgTable(
  "portal_accounts",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id")
      .notNull()
      .unique() // una sola cuenta de portal por cliente
      .references(() => clients.id),
    status: varchar("status", { length: 20 }).notNull().default("no_access"),
    passwordHash: varchar("password_hash", { length: 255 }),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    passwordGeneratedAt: timestamp("password_generated_at", { withTimezone: true }),
    // El bloqueo por intentos fallidos vive en login_attempts (igual que el panel).
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  () => [
    check("portal_accounts_status_check", sql`status in ('no_access', 'active')`),
    // Una cuenta activa siempre tiene contraseña.
    check(
      "portal_accounts_password_check",
      sql`status = 'no_access' or password_hash is not null`,
    ),
  ],
);

export const rewards = pgTable(
  "rewards",
  {
    id: serial("id").primaryKey(),
    type: varchar("type", { length: 20 }).notNull(), // product | discount
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    photoUrl: text("photo_url"), // URL de Vercel Blob; la foto nunca va en la base
    pointsRequired: integer("points_required").notNull(),
    stock: integer("stock"), // null = ilimitado (solo descuentos)
    minLevel: varchar("min_level", { length: 10 }).notNull().default("Bronce"),
    perClientLimit: integer("per_client_limit"), // null = sin límite
    isActive: boolean("is_active").notNull().default(true),
    // Solo para descuentos:
    discountType: varchar("discount_type", { length: 20 }), // percentage | fixed
    discountValue: dinero("discount_value"),
    minPurchase: dinero("min_purchase"),
    validityDays: integer("validity_days"),
    sourceProductId: integer("source_product_id"), // id de /products si se importó
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [
    // Un producto de fakeapi.dev se importa una sola vez (varios null sí se permiten).
    uniqueIndex("rewards_source_product_id_key").on(t.sourceProductId),
    check("rewards_type_check", sql`type in ('product', 'discount')`),
    check("rewards_points_required_check", sql`points_required > 0`),
    check("rewards_stock_check", sql`stock is null or stock >= 0`),
    check("rewards_min_level_check", sql`min_level in ('Bronce', 'Plata', 'Oro')`),
    check("rewards_per_client_limit_check", sql`per_client_limit is null or per_client_limit > 0`),
    check("rewards_min_purchase_check", sql`min_purchase is null or min_purchase >= 0`),
    // Un producto tiene stock finito y ningún campo de descuento.
    check(
      "rewards_product_check",
      sql`type <> 'product' or (
        stock is not null and discount_type is null and discount_value is null
        and min_purchase is null and validity_days is null)`,
    ),
    // Un descuento necesita tipo, valor positivo y vigencia; un porcentaje no pasa de 100.
    check(
      "rewards_discount_check",
      sql`type <> 'discount' or (
        discount_type in ('percentage', 'fixed') and discount_value > 0 and validity_days > 0
        and (discount_type <> 'percentage' or discount_value <= 100))`,
    ),
  ],
);

export const redemptions = pgTable(
  "redemptions",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    rewardId: integer("reward_id")
      .notNull()
      .references(() => rewards.id),
    points: integer("points").notNull(), // puntos que costó (se copian al canjear)
    status: varchar("status", { length: 20 }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [
    check("redemptions_points_check", sql`points > 0`),
    check(
      "redemptions_status_check",
      sql`status in ('pending', 'delivered', 'cancelled', 'coupon_issued')`,
    ),
    check("redemptions_cancelled_check", sql`status <> 'cancelled' or cancelled_at is not null`),
    index("redemptions_client_id_idx").on(t.clientId),
    index("redemptions_reward_id_idx").on(t.rewardId),
  ],
);

export const coupons = pgTable(
  "coupons",
  {
    id: serial("id").primaryKey(),
    // null en los cupones de regalo (no salen de un canje de puntos).
    redemptionId: integer("redemption_id")
      .unique() // un cupón por canje
      .references(() => redemptions.id),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id),
    rewardId: integer("reward_id") // el descuento que da el cupón
      .notNull()
      .references(() => rewards.id),
    origin: varchar("origin", { length: 20 }).notNull().default("canje"), // canje | riesgo | cumpleanos
    code: varchar("code", { length: 20 }).notNull().unique(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    expiresAt: date("expires_at").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [
    index("coupons_client_id_idx").on(t.clientId),
    check("coupons_origin_check", sql`origin in ('canje', 'riesgo', 'cumpleanos')`),
    // Solo los cupones de un canje tienen canje; los de regalo, no.
    check("coupons_redemption_check", sql`(origin = 'canje') = (redemption_id is not null)`),
    check("coupons_code_check", sql`code ~ '^LEAL-[A-Z0-9]{4}-[A-Z0-9]{4}$'`),
    check("coupons_status_check", sql`status in ('active', 'used', 'expired', 'cancelled')`),
    check("coupons_used_check", sql`status <> 'used' or used_at is not null`),
  ],
);
