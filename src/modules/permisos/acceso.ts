/**
 * Reglas de acceso como funciones puras (sin base de datos ni Next),
 * para poder probarlas con facilidad.
 */
import type { Permiso } from "./catalogo";

export type UsuarioActual = {
  id: number;
  email: string;
  name: string;
  roleId: number;
  roleName: string;
  mustChangePassword: boolean;
  sessionId: string;
  permisos: ReadonlySet<Permiso>;
};

export function tienePermiso(usuario: UsuarioActual, permiso: Permiso): boolean {
  return usuario.permisos.has(permiso);
}

/**
 * Decide el código HTTP de una petición:
 * - 401: no hay sesión válida.
 * - 403: hay sesión pero falta el permiso, o debe cambiar su contraseña primero.
 * - 200: puede continuar.
 * `permiso = null` significa "basta con haber iniciado sesión".
 */
export function evaluarAcceso(
  usuario: UsuarioActual | null,
  permiso: Permiso | null,
  opciones: { permitirCambioPendiente?: boolean } = {},
): 200 | 401 | 403 {
  if (!usuario) return 401;
  if (usuario.mustChangePassword && !opciones.permitirCambioPendiente) return 403;
  if (permiso && !tienePermiso(usuario, permiso)) return 403;
  return 200;
}
