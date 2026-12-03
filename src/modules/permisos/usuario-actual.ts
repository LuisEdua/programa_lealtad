import { eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { internalUsers, permissions, rolePermissions, roles } from "@/db/schema";
import { leerSesion } from "@/modules/auth/sesiones";
import { TODOS_LOS_PERMISOS, type Permiso } from "./catalogo";
import type { UsuarioActual } from "./acceso";

/**
 * Usuario interno de la sesión actual, con su rol y permisos leídos de la base
 * en cada petición (si el administrador le quita un permiso, aplica de inmediato).
 *
 * `cache` de React guarda el resultado solo durante UNA petición: si el layout y
 * la página lo piden, se consulta la base una sola vez.
 */
export const obtenerUsuarioActual = cache(async (): Promise<UsuarioActual | null> => {
  const sesion = await leerSesion("internal");
  if (!sesion) return null;

  const db = getDb();
  const [usuario] = await db
    .select({
      id: internalUsers.id,
      email: internalUsers.email,
      name: internalUsers.name,
      roleId: internalUsers.roleId,
      roleName: roles.name,
      isActive: internalUsers.isActive,
      mustChangePassword: internalUsers.mustChangePassword,
    })
    .from(internalUsers)
    .innerJoin(roles, eq(roles.id, internalUsers.roleId))
    .where(eq(internalUsers.id, sesion.accountId))
    .limit(1);

  // Un usuario desactivado pierde el acceso aunque su sesión siga vigente.
  if (!usuario || !usuario.isActive) return null;

  const filas = await db
    .select({ name: permissions.name })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(rolePermissions.roleId, usuario.roleId));

  // Solo cuentan los permisos que existen en el catálogo del código.
  const validos = new Set<string>(TODOS_LOS_PERMISOS);
  const permisos = new Set(filas.map((f) => f.name).filter((n): n is Permiso => validos.has(n)));

  const { isActive: _activo, ...datos } = usuario;
  return { ...datos, sessionId: sesion.id, permisos };
});
