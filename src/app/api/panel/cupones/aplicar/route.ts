import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { aplicarCupon } from "@/modules/recompensas/canje";

const esquema = z.object({ codigo: z.string().trim().min(1, "Escribe el código").max(20) });

// POST /api/panel/cupones/aplicar  { codigo }  → marca el cupón como usado (de canje o de regalo)
export const POST = conPermiso(PERMISOS.GESTIONAR_CANJES, async (req, _ctx, usuario) => {
  const { codigo } = await leerCuerpo(req, esquema);
  const { cuponId, canjeId } = await aplicarCupon(codigo);
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "aplicar_cupon",
    target: canjeId === null ? `coupon:${cuponId}` : `canje:${canjeId}`,
    ip: obtenerIp(req.headers),
  });
  return Response.json({ ok: true, cuponId, canjeId });
});
