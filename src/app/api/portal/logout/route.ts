import { registrarAuditoria } from "@/lib/auditoria";
import { obtenerIp } from "@/lib/ip";
import { cerrarSesion } from "@/modules/auth/sesiones";
import { origenPermitido } from "@/modules/permisos/guardas";
import { obtenerClienteActual } from "@/modules/portal/cliente-actual";

// POST /api/portal/logout
export async function POST(req: Request) {
  if (!origenPermitido(req)) return Response.json({ error: "Origen no permitido" }, { status: 403 });
  const cliente = await obtenerClienteActual();
  await cerrarSesion("portal");
  if (cliente) {
    await registrarAuditoria({ actorType: "portal", actorId: cliente.clientId, action: "logout", ip: obtenerIp(req.headers) });
  }
  return Response.json({ ok: true });
}
