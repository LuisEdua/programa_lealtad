import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo, leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { editarRecompensa, esquemaRecompensa } from "@/modules/recompensas/catalogo";

type Ctx = { params: Promise<{ id: string }> };

// PUT /api/panel/recompensas/:id  → edita todos los campos (menos el tipo)
export const PUT = conPermiso<Ctx>(PERMISOS.GESTIONAR_CATALOGO, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  await editarRecompensa(id, await leerCuerpo(req, esquemaRecompensa));
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "editar_recompensa",
    target: `reward:${id}`,
    ip: obtenerIp(req.headers),
  });
  return Response.json({ ok: true });
});
