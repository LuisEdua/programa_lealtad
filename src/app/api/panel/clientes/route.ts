import { leerPaginacion } from "@/lib/paginacion";
import { clientesParaApi, PAGINA_INICIAL } from "@/modules/clientes/api-clientes";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";

// GET /api/panel/clientes?page=N&per_page=M → { data: [clientes con todos sus datos], meta }
// Sin parámetros: página 1 de 100. per_page máximo 1000. El gasto solo con "ver_montos".
export const GET = conPermiso(PERMISOS.BUSCAR_CLIENTE, async (req, _ctx, usuario) => {
  const paginacion = leerPaginacion(new URL(req.url)) ?? PAGINA_INICIAL;
  return Response.json(await clientesParaApi(paginacion, usuario.permisos.has(PERMISOS.VER_MONTOS)), {
    headers: { "Cache-Control": "no-store" },
  });
});
