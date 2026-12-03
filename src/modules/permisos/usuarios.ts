/**
 * Usuarios internos: crear, editar, activar/desactivar y restablecer contraseña.
 * Solo lo usan rutas protegidas con el permiso "gestionar_usuarios".
 */
import { and, asc, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { internalUsers, roles } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio } from "@/lib/http";
import { generarContrasenaTemporal, hashContrasena } from "@/modules/auth/contrasenas";
import { revocarSesionesDeCuenta } from "@/modules/auth/sesiones";
import type { UsuarioActual } from "./acceso";
import { ROL_ADMINISTRADOR } from "./catalogo";
import { reglaUltimoAdministrador } from "./reglas";

const email = z.string().trim().toLowerCase().pipe(z.email("correo inválido").max(255));
const nombre = z.string().trim().min(2, "mínimo 2 caracteres").max(255);
const idRol = z.number().int().positive();

export const esquemaNuevoUsuario = z.object({ email, name: nombre, roleId: idRol });

export const esquemaEdicionUsuario = z
  .object({ email, name: nombre, roleId: idRol, isActive: z.boolean() })
  .partial()
  .refine((datos) => Object.keys(datos).length > 0, "No hay cambios");

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function listarUsuarios() {
  return getDb()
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
    .orderBy(asc(internalUsers.name));
}

async function exigirRol(db: Db | Tx, roleId: number) {
  const [rol] = await db.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId));
  if (!rol) throw new ErrorDeNegocio("El rol no existe", 400);
}

async function exigirCorreoLibre(db: Db | Tx, correo: string, exceptoId?: number) {
  const condicion = exceptoId
    ? and(eq(internalUsers.email, correo), ne(internalUsers.id, exceptoId))
    : eq(internalUsers.email, correo);
  const [existe] = await db.select({ id: internalUsers.id }).from(internalUsers).where(condicion);
  if (existe) throw new ErrorDeNegocio("Ya existe un usuario con ese correo", 409);
}

/** Crea un usuario con contraseña temporal. La contraseña se devuelve UNA vez y no se guarda. */
export async function crearUsuario(
  datos: z.infer<typeof esquemaNuevoUsuario>,
  actor: UsuarioActual,
  ip: string | null,
) {
  const db = getDb();
  await exigirRol(db, datos.roleId);
  await exigirCorreoLibre(db, datos.email);

  const contrasenaTemporal = generarContrasenaTemporal();
  const [creado] = await db
    .insert(internalUsers)
    .values({ ...datos, passwordHash: await hashContrasena(contrasenaTemporal), mustChangePassword: true })
    .returning({ id: internalUsers.id });

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "crear_usuario",
    target: `internal_user:${creado!.id}`,
    detail: { email: datos.email, roleId: datos.roleId },
    ip,
  });
  return { id: creado!.id, contrasenaTemporal };
}

/**
 * Edita un usuario. La regla del último administrador se revisa dentro de una
 * transacción que bloquea la fila del rol Administrador (FOR UPDATE): si dos
 * personas intentan desactivar a los dos últimos administradores al mismo
 * tiempo, la segunda espera a la primera y ve el conteo ya actualizado.
 */
export async function editarUsuario(
  id: number,
  cambios: z.infer<typeof esquemaEdicionUsuario>,
  actor: UsuarioActual,
  ip: string | null,
) {
  if (id === actor.id && cambios.isActive === false) {
    throw new ErrorDeNegocio("No puedes desactivar tu propia cuenta", 409);
  }

  const resultado = await getDb().transaction(async (tx) => {
    const [rolAdmin] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.name, ROL_ADMINISTRADOR))
      .for("update");

    const [usuario] = await tx
      .select({ roleId: internalUsers.roleId, isActive: internalUsers.isActive })
      .from(internalUsers)
      .where(eq(internalUsers.id, id))
      .for("update");
    if (!usuario) throw new ErrorDeNegocio("Usuario no encontrado", 404);

    if (cambios.roleId !== undefined) await exigirRol(tx, cambios.roleId);
    if (cambios.email !== undefined) await exigirCorreoLibre(tx, cambios.email, id);

    const [conteo] = await tx
      .select({ total: count() })
      .from(internalUsers)
      .where(and(eq(internalUsers.roleId, rolAdmin?.id ?? -1), eq(internalUsers.isActive, true)));
    const adminsActivos = conteo?.total ?? 0;

    const esAdmin = (roleId: number, activo: boolean) => activo && roleId === rolAdmin?.id;
    const problema = reglaUltimoAdministrador({
      adminsActivos,
      eraAdminActivo: esAdmin(usuario.roleId, usuario.isActive),
      seraAdminActivo: esAdmin(cambios.roleId ?? usuario.roleId, cambios.isActive ?? usuario.isActive),
    });
    if (problema) throw new ErrorDeNegocio(problema, 409);

    await tx.update(internalUsers).set(cambios).where(eq(internalUsers.id, id));
    return { seDesactivo: usuario.isActive && cambios.isActive === false };
  });

  // Un usuario desactivado pierde sus sesiones abiertas de inmediato.
  if (resultado.seDesactivo) await revocarSesionesDeCuenta("internal", id);

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "editar_usuario",
    target: `internal_user:${id}`,
    detail: cambios,
    ip,
  });
}

/** Nueva contraseña temporal: invalida la anterior y cierra sus sesiones. */
export async function restablecerContrasenaUsuario(id: number, actor: UsuarioActual, ip: string | null) {
  const contrasenaTemporal = generarContrasenaTemporal();
  const actualizados = await getDb()
    .update(internalUsers)
    .set({ passwordHash: await hashContrasena(contrasenaTemporal), mustChangePassword: true })
    .where(eq(internalUsers.id, id))
    .returning({ id: internalUsers.id, email: internalUsers.email, name: internalUsers.name });
  const usuario = actualizados[0];
  if (!usuario) throw new ErrorDeNegocio("Usuario no encontrado", 404);

  await revocarSesionesDeCuenta("internal", id);
  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "restablecer_contrasena",
    target: `internal_user:${id}`,
    ip,
  });
  return { contrasenaTemporal, usuario: { email: usuario.email, name: usuario.name } };
}
