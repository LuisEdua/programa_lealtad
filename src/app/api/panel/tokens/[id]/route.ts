import { leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { revocarTokenApi } from "@/modules/permisos/tokens-api";

type Ctx = { params: Promise<{ id: string }> };

// DELETE /api/panel/tokens/:id  → revoca el token (la fila se conserva como historial)
export const DELETE = conPermiso<Ctx>(PERMISOS.GESTIONAR_TOKENS, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  await revocarTokenApi(id, usuario, obtenerIp(req.headers));
  return Response.json({ ok: true });
});
