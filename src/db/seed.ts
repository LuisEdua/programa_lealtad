/**
 * Seed: carga en la base los roles iniciales con sus permisos.
 *
 * Cómo correrlo:  npm run db:seed
 * (Node ejecuta este archivo .ts directamente; por eso los imports llevan
 * extensión ".ts" y no usan el alias "@/".)
 *
 * Es idempotente: se puede correr muchas veces sin duplicar nada.
 * - Permisos: NO se guardan en la base. Son la lista fija de
 *   src/modules/permisos/catalogo.ts; la base solo guarda qué permisos tiene cada rol.
 * - Roles iniciales: se crean solo si no existen. Sus permisos por defecto se
 *   asignan solo al crearlos, para no pisar cambios que haya hecho el administrador.
 * - Administrador: siempre recibe todos los permisos (si se agrega uno nuevo
 *   al catálogo, el administrador lo obtiene al volver a correr el seed).
 */
import { inArray } from "drizzle-orm";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import {
  ROL_ADMINISTRADOR,
  ROLES_INICIALES,
  TODOS_LOS_PERMISOS,
} from "../modules/permisos/catalogo.ts";
import { errorParaLog } from "../lib/error-seguro.ts";
import { crearPool } from "./pool.ts";
import * as schema from "./schema.ts";

type Db = NeonDatabase<typeof schema>;

export async function sembrarPermisosYRoles(db: Db) {
  // Todo en una transacción: o queda completo o no queda nada.
  await db.transaction(async (tx) => {
    // 1. Roles iniciales. `returning` solo devuelve los que se insertaron ahora.
    const rolesNuevos = await tx
      .insert(schema.roles)
      .values(
        ROLES_INICIALES.map((r) => ({ name: r.nombre, description: r.descripcion, isSystem: true })),
      )
      .onConflictDoNothing({ target: schema.roles.name })
      .returning({ id: schema.roles.id, name: schema.roles.name });

    const todosLosRoles = await tx
      .select({ id: schema.roles.id, name: schema.roles.name })
      .from(schema.roles)
      .where(inArray(schema.roles.name, ROLES_INICIALES.map((r) => r.nombre)));

    // 2. Permisos por rol: a los roles recién creados y siempre al Administrador.
    const nombresNuevos = new Set(rolesNuevos.map((r) => r.name));
    const asignaciones: { roleId: number; permission: string }[] = [];

    for (const rol of todosLosRoles) {
      const definicion = ROLES_INICIALES.find((r) => r.nombre === rol.name);
      if (!definicion) continue;
      if (!nombresNuevos.has(rol.name) && rol.name !== ROL_ADMINISTRADOR) continue;

      for (const permiso of definicion.permisos) {
        asignaciones.push({ roleId: rol.id, permission: permiso });
      }
    }

    if (asignaciones.length > 0) {
      await tx.insert(schema.rolePermissions).values(asignaciones).onConflictDoNothing();
    }

    console.log(
      `Seed listo: ${TODOS_LOS_PERMISOS.length} permisos en el código, ${rolesNuevos.length} roles nuevos, ` +
        `${asignaciones.length} asignaciones revisadas.`,
    );
  });
}

// Solo se ejecuta cuando se corre el archivo directamente (no cuando se importa).
if (import.meta.main) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // Sin archivo: se usan las variables del sistema.
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Falta DATABASE_URL (ver .env.example)");
    process.exit(1);
  }

  const pool = crearPool(url);
  try {
    await sembrarPermisosYRoles(drizzle({ client: pool, schema }));
  } catch (error) {
    console.error("Seed falló:", errorParaLog(error)); // sin la contraseña de la base
    process.exitCode = 1;
  } finally {
    await pool.end(); // cerrar la conexión para que el proceso termine
  }
}
