import { leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { restablecerContrasenaUsuario } from "@/modules/permisos/usuarios";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/panel/usuarios/:id/restablecer  → nueva contraseña temporal (una sola vez)
export const POST = conPermiso<Ctx>(PERMISOS.GESTIONAR_USUARIOS, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  const resultado = await restablecerContrasenaUsuario(id, usuario, obtenerIp(req.headers));
  return Response.json(resultado);
});
