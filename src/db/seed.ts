/**
 * Seed: carga en la base los permisos fijos y los roles iniciales.
 *
 * Cómo correrlo:  npm run db:seed
 * (Node ejecuta este archivo .ts directamente; por eso los imports llevan
 * extensión ".ts" y no usan el alias "@/".)
 *
 * Es idempotente: se puede correr muchas veces sin duplicar nada.
 * - Permisos: se insertan si faltan; si ya existen, se actualiza su descripción.
 * - Roles iniciales: se crean solo si no existen. Sus permisos por defecto se
 *   asignan solo al crearlos, para no pisar cambios que haya hecho el administrador.
 * - Administrador: siempre recibe todos los permisos (si se agrega uno nuevo
 *   al catálogo, el administrador lo obtiene al volver a correr el seed).
 */
import { Pool } from "@neondatabase/serverless";
import { inArray, sql } from "drizzle-orm";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import {
  DESCRIPCION_PERMISOS,
  ROL_ADMINISTRADOR,
  ROLES_INICIALES,
  TODOS_LOS_PERMISOS,
} from "../modules/permisos/catalogo.ts";
import * as schema from "./schema.ts";

type Db = NeonDatabase<typeof schema>;
    
export async function sembrarPermisosYRoles(db: Db) {
  // Todo en una transacción: o queda completo o no queda nada.
  await db.transaction(async (tx) => {
    // 1. Permisos del catálogo.
    await tx
      .insert(schema.permissions)
      .values(TODOS_LOS_PERMISOS.map((p) => ({ name: p, description: DESCRIPCION_PERMISOS[p] })))
      .onConflictDoUpdate({
        target: schema.permissions.name,
        set: { description: sql`excluded.description` }, // "excluded" = la fila que intentamos insertar
      });

    const permisosEnBase = await tx
      .select({ id: schema.permissions.id, name: schema.permissions.name })
      .from(schema.permissions)
      .where(inArray(schema.permissions.name, TODOS_LOS_PERMISOS));
    const idDePermiso = new Map(permisosEnBase.map((p) => [p.name, p.id]));

    // 2. Roles iniciales. `returning` solo devuelve los que se insertaron ahora.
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

    // 3. Permisos por rol: a los roles recién creados y siempre al Administrador.
    const nombresNuevos = new Set(rolesNuevos.map((r) => r.name));
    const asignaciones: { roleId: number; permissionId: number }[] = [];

    for (const rol of todosLosRoles) {
      const definicion = ROLES_INICIALES.find((r) => r.nombre === rol.name);
      if (!definicion) continue;
      if (!nombresNuevos.has(rol.name) && rol.name !== ROL_ADMINISTRADOR) continue;

      for (const permiso of definicion.permisos) {
        const permissionId = idDePermiso.get(permiso);
        if (permissionId === undefined) throw new Error(`Permiso sin id: ${permiso}`);
        asignaciones.push({ roleId: rol.id, permissionId });
      }
    }

    if (asignaciones.length > 0) {
      await tx.insert(schema.rolePermissions).values(asignaciones).onConflictDoNothing();
    }

    console.log(
      `Seed listo: ${permisosEnBase.length} permisos, ${rolesNuevos.length} roles nuevos, ` +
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

  const pool = new Pool({ connectionString: url });
  try {
    await sembrarPermisosYRoles(drizzle({ client: pool, schema }));
  } finally {
    await pool.end(); // cerrar la conexión para que el proceso termine
  }
}
