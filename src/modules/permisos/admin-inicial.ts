/**
 * Administrador inicial automático: si ADMIN_INICIAL_EMAIL y ADMIN_INICIAL_NOMBRE están
 * definidas y ese usuario no existe, se crea con rol Administrador y una contraseña temporal
 * que se ENVÍA POR CORREO. Se revisa en dos momentos:
 * - en cada deploy de Vercel, justo después de migrar y sembrar (src/db/preparar-despliegue.ts);
 * - al arrancar el servidor (src/instrumentation.ts), por si el deploy no pudo crearlo.
 *
 * Imports relativos con ".ts" (sin alias "@/") porque el script del deploy lo ejecuta Node directo.
 *
 * La contraseña nunca se imprime: al arrancar no hay pantalla, y los logs no son lugar para
 * secretos. Por eso:
 * - sin Brevo configurado, no se crea nada (solo un aviso en el log);
 * - si el correo falla, el usuario recién creado se borra, y el siguiente arranque lo reintenta.
 *   Así nunca queda un administrador con una contraseña que nadie recibió.
 *
 * Es idempotente: si el usuario ya existe, no hace nada (ni cambia su contraseña).
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { NeonDatabase } from "drizzle-orm/neon-serverless";
import type * as schema from "../../db/schema.ts";
import { auditLog, internalUsers, roles } from "../../db/schema.ts";
import { generarContrasenaTemporal, hashContrasena } from "../auth/contrasenas.ts";
import { correoConfigurado, enviarCorreo } from "../correo/brevo.ts";
import { correoUsuarioNuevo } from "../correo/plantillas.ts";
import { urlDeLaApp } from "../correo/url-app.ts";
import { ROL_ADMINISTRADOR } from "./catalogo.ts";

const esquema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(255)),
  nombre: z.string().trim().min(2).max(255),
});

export type ResultadoAdminInicial =
  | "sin_configurar" // no hay variables: no se pidió
  | "invalido" // variables con formato incorrecto
  | "sin_correo" // falta Brevo: no hay cómo entregar la contraseña
  | "sin_rol" // falta correr el seed
  | "ya_existe"
  | "creado"
  | "correo_fallido"; // se creó, el correo no salió y se deshizo

/** Lee las variables. null = no se configuró; "invalido" = mal escritas. */
export function leerConfigAdminInicial(env: Record<string, string | undefined>) {
  const email = env.ADMIN_INICIAL_EMAIL?.trim();
  const nombre = env.ADMIN_INICIAL_NOMBRE?.trim();
  if (!email && !nombre) return null;
  const r = esquema.safeParse({ email, nombre });
  return r.success ? r.data : ("invalido" as const);
}

/** `db`: la conexión de la app (getDb()) o la que abre el script del deploy. */
export async function asegurarAdminInicial(db: NeonDatabase<typeof schema>): Promise<ResultadoAdminInicial> {
  const config = leerConfigAdminInicial(process.env);
  if (config === null) return "sin_configurar";
  if (config === "invalido") {
    console.error("Admin inicial: ADMIN_INICIAL_EMAIL o ADMIN_INICIAL_NOMBRE no son válidos; no se crea.");
    return "invalido";
  }

  const [existe] = await db
    .select({ id: internalUsers.id })
    .from(internalUsers)
    .where(eq(internalUsers.email, config.email));
  if (existe) return "ya_existe";

  if (!correoConfigurado()) {
    console.warn("Admin inicial: falta configurar Brevo para enviar la contraseña; no se crea.");
    return "sin_correo";
  }

  const [rol] = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, ROL_ADMINISTRADOR));
  if (!rol) {
    console.warn("Admin inicial: no existe el rol Administrador (corre npm run db:seed); no se crea.");
    return "sin_rol";
  }

  const temporal = generarContrasenaTemporal();
  // Si dos instancias arrancan a la vez, el UNIQUE del correo deja insertar solo a una.
  const [creado] = await db
    .insert(internalUsers)
    .values({
      email: config.email,
      name: config.nombre,
      passwordHash: await hashContrasena(temporal),
      roleId: rol.id,
      mustChangePassword: true,
    })
    .onConflictDoNothing({ target: internalUsers.email })
    .returning({ id: internalUsers.id });
  if (!creado) return "ya_existe";

  const envio = await enviarCorreo(
    correoUsuarioNuevo({
      nombre: config.nombre,
      email: config.email,
      contrasena: temporal,
      urlLogin: `${urlDeLaApp()}/login`,
    }),
  );
  if (!envio.enviado) {
    // Nadie recibió la contraseña: se deshace para reintentar en el siguiente arranque.
    // (Solo se borra la fila que se acaba de crear, y solo si nadie la ha usado.)
    await db
      .delete(internalUsers)
      .where(and(eq(internalUsers.id, creado.id), eq(internalUsers.mustChangePassword, true)));
    console.error(`Admin inicial: no se pudo enviar el correo (${envio.motivo}); se reintentará al siguiente arranque.`);
    return "correo_fallido";
  }

  await db.insert(auditLog).values([
    {
      actorType: "system",
      action: "crear_usuario",
      target: `internal_user:${creado.id}`,
      detail: { via: "admin-inicial", rol: ROL_ADMINISTRADOR },
    },
    {
      actorType: "system",
      action: "correo_enviado",
      target: `internal_user:${creado.id}`,
      detail: { tipo: "usuario_nuevo", via: "admin-inicial" },
    },
  ]);
  console.log(`Admin inicial: se creó ${config.email} y se le envió su contraseña temporal por correo.`);
  return "creado";
}
