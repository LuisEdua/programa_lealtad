import { listarCumpleanos } from "@/modules/clientes/consultas";
import { conTokenApi, respuestaJson, responderOpciones } from "@/modules/validacion/api";
import { formatoCumpleanos } from "@/modules/validacion/formato";
import { leerPaginacion, listaPaginable } from "@/lib/paginacion";

// GET /api/fidelizacion/cumpleanos → lista completa (sección 6).
// Opcional: ?page=N&per_page=M → { data, meta }.
export const GET = conTokenApi(async (req) => {
  const paginacion = leerPaginacion(new URL(req.url));
  return respuestaJson(listaPaginable(formatoCumpleanos(await listarCumpleanos()), paginacion));
});

export const OPTIONS = responderOpciones;
