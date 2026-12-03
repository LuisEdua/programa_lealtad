import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { esquemaNuevoToken, generarTokenApi } from "@/modules/permisos/tokens-api";

// POST /api/panel/tokens  { name }  → { id, token }  (el token se ve UNA sola vez)
export const POST = conPermiso(PERMISOS.GESTIONAR_TOKENS, async (req, _ctx, usuario) => {
  const { name } = await leerCuerpo(req, esquemaNuevoToken);
  return Response.json(await generarTokenApi(name, usuario, obtenerIp(req.headers)), { status: 201 });
});
