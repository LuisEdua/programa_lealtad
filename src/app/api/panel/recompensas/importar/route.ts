import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { importarProductos } from "@/modules/recompensas/importar-productos";
import { ErrorFuente } from "@/modules/sync/cliente-fakeapi";

// Descargar las 10 páginas de /products tarda ~10 s; se da margen por si hay reintentos.
export const maxDuration = 60;

// POST /api/panel/recompensas/importar  → agrega al catálogo (inactivos) los productos de
// fakeapi.dev que aún no estén. La API key se usa solo aquí, en el servidor.
export const POST = conPermiso(PERMISOS.GESTIONAR_CATALOGO, async (req, _ctx, usuario) => {
  const resultado = await importarProductos().catch((error) => {
    // Un problema de la fuente (401, 429, sin respuesta) se explica; lo demás es un 500 normal.
    if (error instanceof ErrorFuente) throw new ErrorDeNegocio(`No se pudo descargar el catálogo: ${error.message}`, 502);
    throw error;
  });
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "importar_productos",
    target: "rewards",
    detail: resultado,
    ip: obtenerIp(req.headers),
  });
  return Response.json(resultado);
});
