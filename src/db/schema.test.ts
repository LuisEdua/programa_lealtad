import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "./schema";

// Estas pruebas no necesitan base de datos: revisan la definición de las tablas.
// La migración real se prueba contra Postgres (ver docs/fases/01_base_datos.md).

const nombresDeChecks = (tabla: PgTable) => getTableConfig(tabla).checks.map((c) => c.name);

describe("esquema", () => {
  it("tiene las 16 tablas del modelo de datos (los permisos son una lista en el código)", () => {
    const tablas = Object.values(schema)
      .filter((v) => typeof v === "object" && v !== null && Symbol.for("drizzle:Name") in v)
      .map((t) => getTableConfig(t as PgTable).name)
      .sort();
    expect(tablas).toEqual(
      [
        "api_tokens", "audit_log", "clients", "coupons", "internal_users", "login_attempts",
        "orders", "payments", "point_movements", "portal_accounts",
        "redemptions", "rewards", "role_permissions", "roles", "sessions", "sync_runs",
      ],
    );
  });

  it("point_movements tiene UNIQUE (type, reference) para la idempotencia", () => {
    const uniques = getTableConfig(schema.pointMovements).uniqueConstraints;
    const columnas = uniques.map((u) => u.columns.map((c) => c.name));
    expect(columnas).toContainEqual(["type", "reference"]);
  });

  it("las tablas propias tienen sus CHECK", () => {
    expect(nombresDeChecks(schema.pointMovements)).toContain("point_movements_type_sign_check");
    expect(nombresDeChecks(schema.rewards)).toEqual(
      expect.arrayContaining(["rewards_stock_check", "rewards_product_check", "rewards_discount_check"]),
    );
    expect(nombresDeChecks(schema.redemptions)).toContain("redemptions_status_check");
    expect(nombresDeChecks(schema.coupons)).toContain("coupons_code_check");
    expect(nombresDeChecks(schema.portalAccounts)).toContain("portal_accounts_password_check");
  });

  it("los tipos de movimiento son los del formato de la sección 8", () => {
    expect(schema.TIPOS_MOVIMIENTO).toEqual([
      "pago", "reembolso", "bono_orden_entregada", "canje", "devolucion",
    ]);
  });
});
