/**
 * Reglas de la sección 3 como funciones puras (fáciles de probar).
 * Devuelven el mensaje de error, o null si el cambio está permitido.
 */

/**
 * "No se puede desactivar al último administrador."
 * Administrador = usuario ACTIVO con el rol "Administrador".
 * También cuenta cambiarle el rol: dejaría al sistema sin administradores igual.
 */
export function reglaUltimoAdministrador(datos: {
  adminsActivos: number; // cuántos administradores activos hay ANTES del cambio
  eraAdminActivo: boolean;
  seraAdminActivo: boolean;
}): string | null {
  const pierdeUnAdmin = datos.eraAdminActivo && !datos.seraAdminActivo;
  if (pierdeUnAdmin && datos.adminsActivos <= 1) {
    return "No se puede desactivar ni quitar el rol al último administrador activo.";
  }
  return null;
}

/**
 * "No se puede quitar el permiso de gestionar roles al último rol que lo tenga."
 * Si nadie pudiera gestionar roles, nadie podría arreglarlo desde el sistema.
 */
export function reglaUltimoRolConGestionDeRoles(datos: {
  rolesConPermiso: number; // cuántos roles lo tienen ANTES del cambio
  loTenia: boolean;
  loTendra: boolean;
}): string | null {
  if (datos.loTenia && !datos.loTendra && datos.rolesConPermiso <= 1) {
    return "No se puede quitar \"Gestionar roles y permisos\" al último rol que lo tiene.";
  }
  return null;
}
