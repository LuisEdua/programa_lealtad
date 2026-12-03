/**
 * Crea el primer usuario Administrador (o cualquier administrador extra).
 *
 *   npm run db:crear-admin -- --email admin@ejemplo.com --nombre "Ana Admin"
 *
 * Genera una contraseña temporal aleatoria, la muestra UNA sola vez en la
 * terminal y guarda solo su hash. Al entrar, el sistema obliga a cambiarla.
 * Requiere haber corrido antes `npm run db:migrate` y `npm run db:seed`.
 */
import { Pool } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { parseArgs } from "node:util";
import { generarContrasenaTemporal, hashContrasena } from "../modules/auth/contrasenas.ts";
import { ROL_ADMINISTRADOR } from "../modules/permisos/catalogo.ts";
import * as schema from "./schema.ts";

const { values } = parseArgs({
  options: { email: { type: "string" }, nombre: { type: "string" } },
});
const email = values.email?.trim().toLowerCase();
const nombre = values.nombre?.trim();

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !nombre) {
  console.error('Uso: npm run db:crear-admin -- --email correo@ejemplo.com --nombre "Nombre"');
  process.exit(1);
}

try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin archivo: se usan las variables del sistema.
}
if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL (ver .env.example)");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });

try {
  const [rol] = await db
    .select({ id: schema.roles.id })
    .from(schema.roles)
    .where(eq(schema.roles.name, ROL_ADMINISTRADOR));
  if (!rol) throw new Error("No existe el rol Administrador. Corre primero: npm run db:seed");

  const temporal = generarContrasenaTemporal();
  const creados = await db
    .insert(schema.internalUsers)
    .values({
      email,
      name: nombre,
      passwordHash: await hashContrasena(temporal),
      roleId: rol.id,
      mustChangePassword: true,
    })
    .onConflictDoNothing({ target: schema.internalUsers.email })
    .returning({ id: schema.internalUsers.id });

  if (creados.length === 0) throw new Error(`Ya existe un usuario con el correo ${email}`);

  await db.insert(schema.auditLog).values({
    actorType: "system",
    action: "crear_usuario",
    target: `internal_user:${creados[0]!.id}`,
    detail: { via: "crear-admin", rol: ROL_ADMINISTRADOR },
  });

  console.log(`\nAdministrador creado: ${email}`);
  console.log(`Contraseña temporal (se muestra solo esta vez): ${temporal}\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
