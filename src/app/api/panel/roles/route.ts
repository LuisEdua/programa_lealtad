import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { crearRol, esquemaRol } from "@/modules/permisos/roles";

// POST /api/panel/roles  { name, description?, permisos: [...] }
export const POST = conPermiso(PERMISOS.GESTIONAR_ROLES, async (req, _ctx, usuario) => {
  const datos = await leerCuerpo(req, esquemaRol);
  return Response.json(await crearRol(datos, usuario, obtenerIp(req.headers)), { status: 201 });
});
