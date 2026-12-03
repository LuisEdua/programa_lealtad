import { leerCuerpo, leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { editarUsuario, esquemaEdicionUsuario } from "@/modules/permisos/usuarios";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/panel/usuarios/:id  { email?, name?, roleId?, isActive? }
export const PATCH = conPermiso<Ctx>(PERMISOS.GESTIONAR_USUARIOS, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  const cambios = await leerCuerpo(req, esquemaEdicionUsuario);
  await editarUsuario(id, cambios, usuario, obtenerIp(req.headers));
  return Response.json({ ok: true });
});
