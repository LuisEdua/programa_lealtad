import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { listarCumpleanos, listarEnRiesgo, ventanaDeCumpleanos } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { enviarCuponesDeRegalo, ORIGENES_REGALO } from "@/modules/recompensas/regalos";

// Con correo, ~300 envíos de 5 en 5 tardan del orden de un minuto; se da margen.
export const maxDuration = 300;

const esquema = z
  .object({
    lista: z.enum(ORIGENES_REGALO),
    vista: z.enum(["mes", "corte"]).default("mes"), // solo para cumpleaños: la pestaña elegida
    rewardId: z.number().int().positive(),
    // "todos" o los ids seleccionados en la pantalla (se filtran contra la lista del servidor).
    destinatarios: z.union([z.literal("todos"), z.array(z.number().int().positive()).min(1).max(1000)]),
    enviarCorreo: z.boolean().default(false),
  })
  .strict();

// POST /api/panel/cupones/regalo  { lista, vista?, rewardId, destinatarios, enviarCorreo? }
// Envía cupones de regalo a la lista (todos o los seleccionados). La lista la calcula el
// servidor, igual que en la pantalla: un id seleccionado que no esté en ella se ignora.
export const POST = conPermiso(PERMISOS.ENVIAR_CUPONES, async (req, _ctx, usuario) => {
  const { lista, vista, rewardId, destinatarios, enviarCorreo } = await leerCuerpo(req, esquema);
  const clientes = lista === "riesgo" ? await listarEnRiesgo() : await listarCumpleanos(ventanaDeCumpleanos(vista));

  const resultado = await enviarCuponesDeRegalo({
    origen: lista,
    rewardId,
    lista: clientes.map((c) => ({ id: c.id, name: c.name, email: c.email })),
    seleccion: destinatarios === "todos" ? null : destinatarios,
    enviarCorreo,
  });

  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "enviar_cupones_regalo",
    target: `reward:${rewardId}`,
    detail: {
      lista,
      ...(lista === "cumpleanos" ? { vista } : {}),
      destinatarios: destinatarios === "todos" ? "todos" : "seleccionados",
      enviados: resultado.enviados,
      yaRecibieron: resultado.yaRecibieron,
      correos: resultado.correos,
    },
    ip: obtenerIp(req.headers),
  });
  return Response.json(resultado);
});
