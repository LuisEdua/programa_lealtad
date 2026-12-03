import { leerCuerpo, leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { editarRol, esquemaRol } from "@/modules/permisos/roles";

type Ctx = { params: Promise<{ id: string }> };

// PUT /api/panel/roles/:id  { name, description?, permisos: [...] }  (reemplaza la lista completa)
export const PUT = conPermiso<Ctx>(PERMISOS.GESTIONAR_ROLES, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  const datos = await leerCuerpo(req, esquemaRol);
  await editarRol(id, datos, usuario, obtenerIp(req.headers));
  return Response.json({ ok: true });
});
