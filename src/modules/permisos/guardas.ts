/**
 * Guardas de permisos reutilizables. Se usan en el servidor, nunca en el navegador.
 *
 * - Páginas:          await requerirPermiso("ver_resumen")
 * - Rutas de la API:  export const POST = conPermiso("gestionar_usuarios", async (req, ctx, usuario) => ...)
 *
 * Ocultar botones en pantalla no basta: cada página y cada endpoint llama a una guarda.
 */
import { forbidden, redirect } from "next/navigation";
import { respuestaDeError } from "@/lib/http";
import type { Permiso } from "./catalogo";
import { evaluarAcceso, type UsuarioActual } from "./acceso";
import { obtenerUsuarioActual } from "./usuario-actual";

export const RUTA_LOGIN = "/login";
export const RUTA_CAMBIAR_CONTRASENA = "/panel/cambiar-contrasena";

type OpcionesGuarda = { permitirCambioPendiente?: boolean };

/** Para páginas: exige sesión. Sin sesión → login; con cambio pendiente → cambiar contraseña. */
export async function requerirUsuario(opciones: OpcionesGuarda = {}): Promise<UsuarioActual> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) redirect(RUTA_LOGIN);
  if (usuario.mustChangePassword && !opciones.permitirCambioPendiente) {
    redirect(RUTA_CAMBIAR_CONTRASENA);
  }
  return usuario;
}

/** Para páginas: exige sesión y un permiso. Sin el permiso responde 403 (forbidden.tsx). */
export async function requerirPermiso(permiso: Permiso): Promise<UsuarioActual> {
  const usuario = await requerirUsuario();
  if (evaluarAcceso(usuario, permiso) === 403) forbidden();
  return usuario;
}

function respuestaError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/**
 * Protección básica contra CSRF para peticiones que cambian datos: si el
 * navegador manda el header Origin, debe ser el mismo sitio.
 */
export function origenPermitido(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return true;
  const origen = req.headers.get("origin");
  if (!origen) return true; // peticiones que no vienen de un navegador
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origen).host === host;
  } catch {
    return false;
  }
}

/**
 * Para rutas de la API (route.ts). Envuelve el handler y responde:
 * 403 si el origen es otro sitio, 401 sin sesión, 403 sin permiso.
 * `permiso = null` significa "basta con haber iniciado sesión".
 * Si el handler lanza un ErrorDeNegocio, se responde con su código y mensaje.
 */
export function conPermiso<Ctx>(
  permiso: Permiso | null,
  handler: (req: Request, ctx: Ctx, usuario: UsuarioActual) => Promise<Response>,
  opciones: OpcionesGuarda = {},
) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    if (!origenPermitido(req)) return respuestaError(403, "Origen no permitido");

    const usuario = await obtenerUsuarioActual();
    const status = evaluarAcceso(usuario, permiso, opciones);
    if (status === 401 || !usuario) return respuestaError(401, "Inicia sesión para continuar");
    if (status === 403) {
      return respuestaError(
        403,
        usuario.mustChangePassword && !opciones.permitirCambioPendiente
          ? "Debes cambiar tu contraseña antes de continuar"
          : "No tienes permiso para esta acción",
      );
    }
    try {
      return await handler(req, ctx, usuario);
    } catch (error) {
      return respuestaDeError(error);
    }
  };
}
