/**
 * Roles editables: crear roles y marcar qué permisos (de la lista fija) tiene cada uno.
 * Solo lo usan rutas protegidas con el permiso "gestionar_roles".
 */
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { internalUsers, rolePermissions, roles } from "@/db/schema";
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
    .select({ roleId: rolePermissions.roleId, name: rolePermissions.permission })
    .from(rolePermissions);
  const usuarios = await db
    .select({ roleId: internalUsers.roleId, total: count() })
    .from(internalUsers)
    .groupBy(internalUsers.roleId);

  // Solo se muestran los permisos que siguen en la lista del código.
  const validos = new Set<string>(TODOS_LOS_PERMISOS);
  return lista.map((rol) => ({
    ...rol,
    permisos: asignaciones
      .filter((a) => a.roleId === rol.id && validos.has(a.name))
      .map((a) => a.name as Permiso),
    usuarios: usuarios.find((u) => u.roleId === rol.id)?.total ?? 0,
  }));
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
    const permisos = [...new Set(datos.permisos)];
    if (permisos.length > 0) {
      await tx
        .insert(rolePermissions)
        .values(permisos.map((permission) => ({ roleId: rol!.id, permission, assignedBy: actor.id })));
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
 * "gestionar_roles" se revisa en una transacción que bloquea (FOR UPDATE) las
 * asignaciones de ese permiso: si dos personas se lo quitan a la vez a roles
 * distintos, la segunda espera y cuenta con lo que dejó la primera.
 */
export async function editarRol(
  id: number,
  datos: z.infer<typeof esquemaRol>,
  actor: UsuarioActual,
  ip: string | null,
) {
  const cambios = await getDb().transaction(async (tx) => {
    // Roles que hoy tienen "gestionar_roles", bloqueados hasta el final de la transacción.
    const conGestion = await tx
      .select({ roleId: rolePermissions.roleId })
      .from(rolePermissions)
      .where(eq(rolePermissions.permission, PERMISOS.GESTIONAR_ROLES))
      .for("update");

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
      .select({ permission: rolePermissions.permission })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, id));
    const antes = new Set(actuales.map((a) => a.permission));
    const despues = new Set<string>(datos.permisos);

    const problema = reglaUltimoRolConGestionDeRoles({
      rolesConPermiso: conGestion.length,
      loTenia: antes.has(PERMISOS.GESTIONAR_ROLES),
      loTendra: despues.has(PERMISOS.GESTIONAR_ROLES),
    });
    if (problema) throw new ErrorDeNegocio(problema, 409);

    // Solo se tocan las diferencias: los permisos que se quedan conservan su historial.
    // (Si un permiso ya no está en la lista del código, también se quita aquí.)
    const quitar = [...antes].filter((p) => !despues.has(p));
    const agregar = [...despues].filter((p) => !antes.has(p));

    await tx
      .update(roles)
      .set({ name: datos.name, description: datos.description ?? null })
      .where(eq(roles.id, id));
    if (quitar.length > 0) {
      await tx
        .delete(rolePermissions)
        .where(and(eq(rolePermissions.roleId, id), inArray(rolePermissions.permission, quitar)));
    }
    if (agregar.length > 0) {
      await tx
        .insert(rolePermissions)
        .values(agregar.map((permission) => ({ roleId: id, permission, assignedBy: actor.id })));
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
