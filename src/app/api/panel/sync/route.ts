import { obtenerIp } from "@/lib/ip";
import { clientesParaApi, PAGINA_INICIAL } from "@/modules/clientes/api-clientes";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { ejecutarSincronizacion } from "@/modules/sync/ejecutar";

export const maxDuration = 300;

// POST /api/panel/sync — botón "Sincronizar ahora" del panel (solo con permiso).
// Si la corrida termina bien, la respuesta incluye "clientes": la página 1 (100) de todos los
// clientes con sus puntos ya recalculados, más su meta. Las demás: GET /api/panel/clientes?page=N.
export const POST = conPermiso(PERMISOS.EJECUTAR_SINCRONIZACION, async (req, _ctx, usuario) => {
  const resultado = await ejecutarSincronizacion({
    origen: "manual",
    usuarioId: usuario.id,
    ip: obtenerIp(req.headers),
  });
  if (resultado.status !== "success") return Response.json(resultado, { status: 502 });

  const verMontos = usuario.permisos.has(PERMISOS.VER_MONTOS);
  const clientes = await clientesParaApi(PAGINA_INICIAL, verMontos);
  return Response.json({ ...resultado, clientes });
});
