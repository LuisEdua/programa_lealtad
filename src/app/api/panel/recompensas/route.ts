import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { crearRecompensa, esquemaRecompensa } from "@/modules/recompensas/catalogo";

// POST /api/panel/recompensas  → crea una recompensa (la foto se sube aparte)
export const POST = conPermiso(PERMISOS.GESTIONAR_CATALOGO, async (req, _ctx, usuario) => {
  const datos = await leerCuerpo(req, esquemaRecompensa);
  const { id } = await crearRecompensa(datos);
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "crear_recompensa",
    target: `reward:${id}`,
    ip: obtenerIp(req.headers),
  });
  return Response.json({ id }, { status: 201 });
});
