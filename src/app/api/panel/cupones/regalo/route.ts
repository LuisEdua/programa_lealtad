import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { listarCumpleanos, listarEnRiesgo, ventanaDeCumpleanos } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { enviarCuponesDeRegalo, ORIGENES_REGALO } from "@/modules/recompensas/regalos";

const esquema = z
  .object({
    lista: z.enum(ORIGENES_REGALO),
    vista: z.enum(["mes", "corte"]).default("mes"), // solo para cumpleaños: la pestaña elegida
    rewardId: z.number().int().positive(),
  })
  .strict();

// POST /api/panel/cupones/regalo  { lista: "riesgo" | "cumpleanos", vista?, rewardId }
// Envía un cupón de regalo a TODOS los clientes de la lista. La lista la calcula el servidor
// (igual que en la pantalla); el navegador nunca manda ids de clientes.
export const POST = conPermiso(PERMISOS.ENVIAR_CUPONES, async (req, _ctx, usuario) => {
  const { lista, vista, rewardId } = await leerCuerpo(req, esquema);
  const clientes = lista === "riesgo" ? await listarEnRiesgo() : await listarCumpleanos(ventanaDeCumpleanos(vista));

  const resultado = await enviarCuponesDeRegalo({ origen: lista, rewardId, clientIds: clientes.map((c) => c.id) });

  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "enviar_cupones_regalo",
    target: `reward:${rewardId}`,
    detail: { lista, ...(lista === "cumpleanos" ? { vista } : {}), enviados: resultado.enviados, omitidos: resultado.omitidos },
    ip: obtenerIp(req.headers),
  });
  return Response.json(resultado);
});
