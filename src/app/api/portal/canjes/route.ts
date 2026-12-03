import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { conCliente } from "@/modules/portal/guardas";
import { canjear } from "@/modules/recompensas/canje";

// Solo llega el id de la recompensa. El cliente SIEMPRE sale de la sesión:
// aunque alguien mande un clientId en el cuerpo, se ignora (Zod lo descarta).
const esquema = z.object({ rewardId: z.number().int().positive() });

// POST /api/portal/canjes  { rewardId }
export const POST = conCliente(async (req, _ctx, cliente) => {
  const { rewardId } = await leerCuerpo(req, esquema);
  const resultado = await canjear(cliente.clientId, rewardId);
  await registrarAuditoria({
    actorType: "portal",
    actorId: cliente.clientId,
    action: "canjear",
    target: `canje:${resultado.canjeId}`,
    detail: { rewardId, puntos: resultado.puntos },
    ip: obtenerIp(req.headers),
  });
  return Response.json(resultado, { status: 201 });
});
