/**
 * Prepara la base de datos durante la compilación en Vercel: aplica las migraciones
 * que falten, corre el seed (roles y permisos) y crea el administrador inicial si
 * ADMIN_INICIAL_* están definidas y no existe (la contraseña va por correo; ver
 * src/modules/permisos/admin-inicial.ts).
 *
 * Lo llama el build de Vercel, definido en vercel.json (`buildCommand`):
 *   typecheck → pruebas → este script → next build
 * Si algo falla antes, la base no se toca y el deploy se cancela.
 *
 * Solo actúa dentro de Vercel (VERCEL=1, que Vercel define al compilar), por si alguien lo
 * corre a mano en su máquina. En local se usan `npm run db:migrate` y `npm run db:seed`.
 *
 * - Sin DATABASE_URL (por ejemplo, un deploy de Preview sin base) se omite y la
 *   compilación sigue.
 * - Si una migración falla, el proceso termina con error y Vercel cancela el deploy:
 *   sigue en línea la versión anterior, que coincide con la base.
 * - Las dos cosas son idempotentes: las migraciones aplicadas se registran en
 *   drizzle.__drizzle_migrations (la misma tabla que usa `drizzle-kit migrate`) y el
 *   seed no duplica nada. Correrlo en cada deploy es seguro.
 */
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { errorParaLog } from "../lib/error-seguro.ts";
import { crearPool } from "./pool.ts";
import * as schema from "./schema.ts";
import { asegurarAdminInicial } from "../modules/permisos/admin-inicial.ts";
import { sembrarPermisosYRoles } from "./seed.ts";

if (process.env.VERCEL !== "1") {
  console.log("Preparar base: fuera de Vercel no se toca la base (usa npm run db:migrate y db:seed).");
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.log(`Preparar base: no hay DATABASE_URL en este entorno (${process.env.VERCEL_ENV ?? "?"}); se omite.`);
  process.exit(0);
}

const pool = crearPool(url);
try {
  const db = drizzle({ client: pool, schema });
  console.log(`Preparar base (${process.env.VERCEL_ENV}): aplicando migraciones...`);
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Preparar base: corriendo el seed...");
  await sembrarPermisosYRoles(db);
  // El administrador no detiene el deploy: si no se pudo crear, lo reintenta la app al arrancar.
  const admin = await asegurarAdminInicial(db);
  console.log(`Preparar base: administrador inicial → ${admin}.`);
  console.log("Preparar base: lista.");
} catch (error) {
  console.error("Preparar base: falló:", errorParaLog(error)); // sin la contraseña de la base
  process.exitCode = 1;
} finally {
  await pool.end();
}
