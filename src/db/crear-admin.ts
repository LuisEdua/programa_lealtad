/**
 * Crea el primer usuario Administrador (o cualquier administrador extra).
 *
 *   npm run db:crear-admin -- --email admin@ejemplo.com --nombre "Ana Admin"
 *
 * Genera una contraseña temporal aleatoria y guarda solo su hash. Al entrar, el
 * sistema obliga a cambiarla. La contraseña se entrega UNA sola vez, por un solo camino:
 * - si Brevo está configurado y el correo sale, se envía al correo y NO se imprime;
 * - si no, se imprime en la terminal (con el motivo, si el envío falló).
 * El enlace del correo usa APP_URL (por defecto http://localhost:3000).
 * Requiere haber corrido antes `npm run db:migrate` y `npm run db:seed`.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { parseArgs } from "node:util";
import { generarContrasenaTemporal, hashContrasena } from "../modules/auth/contrasenas.ts";
import { enviarCorreo } from "../modules/correo/brevo.ts";
import { correoUsuarioNuevo } from "../modules/correo/plantillas.ts";
import { urlDeLaApp } from "../modules/correo/url-app.ts";
import { ROL_ADMINISTRADOR } from "../modules/permisos/catalogo.ts";
import { errorParaLog } from "../lib/error-seguro.ts";
import { crearPool } from "./pool.ts";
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

const pool = crearPool(process.env.DATABASE_URL);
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

  const target = `internal_user:${creados[0]!.id}`;
  await db.insert(schema.auditLog).values({
    actorType: "system",
    action: "crear_usuario",
    target,
    detail: { via: "crear-admin", rol: ROL_ADMINISTRADOR },
  });

  // Entrega de la contraseña: por correo o, si no sale, en la terminal.
  const urlApp = urlDeLaApp();
  const envio = await enviarCorreo(
    correoUsuarioNuevo({ nombre, email, contrasena: temporal, urlLogin: `${urlApp}/login` }),
  );
  await db.insert(schema.auditLog).values({
    actorType: "system",
    action: envio.enviado ? "correo_enviado" : "correo_no_enviado",
    target,
    detail: { tipo: "usuario_nuevo", via: "crear-admin", ...(envio.enviado ? {} : { motivo: envio.motivo }) },
  });

  console.log(`\nAdministrador creado: ${email}`);
  if (envio.enviado) {
    console.log(`La contraseña temporal se envió a ${email} (enlace: ${urlApp}/login).\n`);
  } else {
    console.log(`No se envió el correo: ${envio.motivo}.`);
    console.log(`Contraseña temporal (se muestra solo esta vez): ${temporal}\n`);
  }
} catch (error) {
  console.error(errorParaLog(error)); // sin la contraseña de la base
  process.exitCode = 1;
} finally {
  await pool.end();
}
