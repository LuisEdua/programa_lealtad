import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { ejecutarSincronizacion } from "@/modules/sync/ejecutar";

export const maxDuration = 300;

// POST /api/panel/sync — botón "Sincronizar ahora" del panel (solo con permiso).
export const POST = conPermiso(PERMISOS.EJECUTAR_SINCRONIZACION, async (req, _ctx, usuario) => {
  const resultado = await ejecutarSincronizacion({
    origen: "manual",
    usuarioId: usuario.id,
    ip: obtenerIp(req.headers),
  });
  return Response.json(resultado, { status: resultado.status === "success" ? 200 : 502 });
});
