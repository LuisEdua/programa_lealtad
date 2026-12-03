import { registrarAuditoria } from "@/lib/auditoria";
import { leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { cancelarCanje } from "@/modules/recompensas/canje";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/panel/canjes/:id/cancelar
export const POST = conPermiso<Ctx>(PERMISOS.GESTIONAR_CANJES, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  await cancelarCanje(id);
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "cancelar_canje",
    target: `canje:${id}`,
    ip: obtenerIp(req.headers),
  });
  return Response.json({ ok: true });
});
