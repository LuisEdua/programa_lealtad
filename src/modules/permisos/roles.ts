/**
 * Roles editables: crear roles y marcar qué permisos (de la lista fija) tiene cada uno.
 * Solo lo usan rutas protegidas con el permiso "gestionar_roles".
 */
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { internalUsers, permissions, rolePermissions, roles } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio } from "@/lib/http";
import type { UsuarioActual } from "./acceso";
import { PERMISOS, TODOS_LOS_PERMISOS, type Permiso } from "./catalogo";
import { reglaUltimoRolConGestionDeRoles } from "./reglas";

export const esquemaRol = z.object({
  name: z.string().trim().min(2, "mínimo 2 caracteres").max(255),
  description: z.string().trim().max(255).nullish(),
  // Solo se aceptan permisos del catálogo: no se pueden inventar nuevos.
  permisos: z.array(z.enum(TODOS_LOS_PERMISOS as [Permiso, ...Permiso[]])),
});

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Roles con sus permisos y cuántos usuarios tienen cada uno. */
export async function listarRoles() {
  const db = getDb();
  const lista = await db
    .select({ id: roles.id, name: roles.name, description: roles.description, isSystem: roles.isSystem })
    .from(roles)
    .orderBy(asc(roles.id));
  const asignaciones = await db
    .select({ roleId: rolePermissions.roleId, name: permissions.name })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId));
  const usuarios = await db
    .select({ roleId: internalUsers.roleId, total: count() })
    .from(internalUsers)
    .groupBy(internalUsers.roleId);

  return lista.map((rol) => ({
    ...rol,
    permisos: asignaciones.filter((a) => a.roleId === rol.id).map((a) => a.name as Permiso),
    usuarios: usuarios.find((u) => u.roleId === rol.id)?.total ?? 0,
  }));
}

/** Mapa nombre de permiso → id en la base. */
async function idsDePermisos(db: Db | Tx, nombres: Permiso[]): Promise<number[]> {
  if (nombres.length === 0) return [];
  const filas = await db
    .select({ id: permissions.id })
    .from(permissions)
    .where(inArray(permissions.name, nombres));
  if (filas.length !== new Set(nombres).size) {
    throw new ErrorDeNegocio("Hay permisos que no existen en la base. Corre npm run db:seed", 500);
  }
  return filas.map((f) => f.id);
}

async function exigirNombreLibre(db: Db | Tx, nombre: string, exceptoId?: number) {
  const [existe] = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, nombre));
  if (existe && existe.id !== exceptoId) throw new ErrorDeNegocio("Ya existe un rol con ese nombre", 409);
}

export async function crearRol(datos: z.infer<typeof esquemaRol>, actor: UsuarioActual, ip: string | null) {
  const id = await getDb().transaction(async (tx) => {
    await exigirNombreLibre(tx, datos.name);
    const [rol] = await tx
      .insert(roles)
      .values({ name: datos.name, description: datos.description ?? null })
      .returning({ id: roles.id });
    const ids = await idsDePermisos(tx, datos.permisos);
    if (ids.length > 0) {
      await tx
        .insert(rolePermissions)
        .values(ids.map((permissionId) => ({ roleId: rol!.id, permissionId, assignedBy: actor.id })));
    }
    return rol!.id;
  });

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "crear_rol",
    target: `role:${id}`,
    detail: { name: datos.name, permisos: datos.permisos },
    ip,
  });
  return { id };
}

/**
 * Edita nombre, descripción y permisos de un rol. La regla del último rol con
 * "gestionar_roles" se revisa en una transacción que bloquea la fila de ese
 * permiso (FOR UPDATE), para que dos cambios simultáneos no la burlen.
 */
export async function editarRol(
  id: number,
  datos: z.infer<typeof esquemaRol>,
  actor: UsuarioActual,
  ip: string | null,
) {
  const cambios = await getDb().transaction(async (tx) => {
    const [permisoRoles] = await tx
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.name, PERMISOS.GESTIONAR_ROLES))
      .for("update");
    if (!permisoRoles) throw new ErrorDeNegocio("Falta el catálogo de permisos. Corre npm run db:seed", 500);

    const [rol] = await tx
      .select({ name: roles.name, isSystem: roles.isSystem })
      .from(roles)
      .where(eq(roles.id, id))
      .for("update");
    if (!rol) throw new ErrorDeNegocio("Rol no encontrado", 404);

    // Los roles iniciales conservan su nombre (el sistema identifica al Administrador por él).
    if (rol.isSystem && datos.name !== rol.name) {
      throw new ErrorDeNegocio("Los roles iniciales no se pueden renombrar", 409);
    }
    await exigirNombreLibre(tx, datos.name, id);

    const actuales = await tx
      .select({ permissionId: rolePermissions.permissionId })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, id));
    const actualesIds = new Set(actuales.map((a) => a.permissionId));
    const nuevosIds = new Set(await idsDePermisos(tx, datos.permisos));

    const [conteo] = await tx
      .select({ total: count() })
      .from(rolePermissions)
      .where(eq(rolePermissions.permissionId, permisoRoles.id));
    const rolesConPermiso = conteo?.total ?? 0;

    const problema = reglaUltimoRolConGestionDeRoles({
      rolesConPermiso,
      loTenia: actualesIds.has(permisoRoles.id),
      loTendra: nuevosIds.has(permisoRoles.id),
    });
    if (problema) throw new ErrorDeNegocio(problema, 409);

    // Solo se tocan las diferencias: los permisos que se quedan conservan su historial.
    const quitar = [...actualesIds].filter((p) => !nuevosIds.has(p));
    const agregar = [...nuevosIds].filter((p) => !actualesIds.has(p));

    await tx
      .update(roles)
      .set({ name: datos.name, description: datos.description ?? null })
      .where(eq(roles.id, id));
    if (quitar.length > 0) {
      await tx
        .delete(rolePermissions)
        .where(and(eq(rolePermissions.roleId, id), inArray(rolePermissions.permissionId, quitar)));
    }
    if (agregar.length > 0) {
      await tx
        .insert(rolePermissions)
        .values(agregar.map((permissionId) => ({ roleId: id, permissionId, assignedBy: actor.id })));
    }
    return { quitados: quitar.length, agregados: agregar.length };
  });

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "editar_rol",
    target: `role:${id}`,
    detail: { name: datos.name, permisos: datos.permisos, ...cambios },
    ip,
  });
}
