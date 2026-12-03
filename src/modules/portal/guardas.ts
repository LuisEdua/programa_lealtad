/**
 * Guardas del portal (equivalentes a las del panel, para clientes).
 *
 * - Páginas:          const cliente = await requerirCliente();
 * - Rutas de la API:  export const POST = conCliente(async (req, ctx, cliente) => ...)
 */
import { redirect } from "next/navigation";
import { respuestaDeError } from "@/lib/http";
import { origenPermitido } from "@/modules/permisos/guardas";
import { obtenerClienteActual, type ClienteActual } from "./cliente-actual";

export const RUTA_LOGIN_PORTAL = "/portal/login";
export const RUTA_CAMBIAR_PORTAL = "/portal/cambiar-contrasena";

type Opciones = { permitirCambioPendiente?: boolean };

/** Para páginas: sin sesión → login; con cambio pendiente → cambiar contraseña. */
export async function requerirCliente(opciones: Opciones = {}): Promise<ClienteActual> {
  const cliente = await obtenerClienteActual();
  if (!cliente) redirect(RUTA_LOGIN_PORTAL);
  if (cliente.mustChangePassword && !opciones.permitirCambioPendiente) redirect(RUTA_CAMBIAR_PORTAL);
  return cliente;
}

/** Para rutas de la API: 403 otro origen, 401 sin sesión, 403 con cambio pendiente. */
export function conCliente<Ctx>(
  handler: (req: Request, ctx: Ctx, cliente: ClienteActual) => Promise<Response>,
  opciones: Opciones = {},
) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    if (!origenPermitido(req)) return Response.json({ error: "Origen no permitido" }, { status: 403 });
    const cliente = await obtenerClienteActual();
    if (!cliente) return Response.json({ error: "Inicia sesión para continuar" }, { status: 401 });
    if (cliente.mustChangePassword && !opciones.permitirCambioPendiente) {
      return Response.json({ error: "Debes cambiar tu contraseña antes de continuar" }, { status: 403 });
    }
    try {
      return await handler(req, ctx, cliente);
    } catch (error) {
      return respuestaDeError(error);
    }
  };
}
