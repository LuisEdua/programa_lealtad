import { registrarAuditoria } from "@/lib/auditoria";
import { obtenerIp } from "@/lib/ip";
import { cerrarSesion } from "@/modules/auth/sesiones";
import { origenPermitido } from "@/modules/permisos/guardas";
import { obtenerUsuarioActual } from "@/modules/permisos/usuario-actual";

// POST /api/auth/logout  — revoca la sesión en la base y borra la cookie.
export async function POST(req: Request) {
  if (!origenPermitido(req)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }

  const usuario = await obtenerUsuarioActual();
  await cerrarSesion("internal");
  if (usuario) {
    await registrarAuditoria({
      actorType: "internal",
      actorId: usuario.id,
      action: "logout",
      ip: obtenerIp(req.headers),
    });
  }
  return Response.json({ ok: true });
}
