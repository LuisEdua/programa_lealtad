import { listarEnRiesgo } from "@/modules/clientes/consultas";
import { conTokenApi, respuestaJson, responderOpciones } from "@/modules/validacion/api";
import { formatoRiesgo } from "@/modules/validacion/formato";
import { leerPaginacion, listaPaginable } from "@/lib/paginacion";

// GET /api/fidelizacion/riesgo → lista completa (sección 6).
// Opcional: ?page=N&per_page=M → { data, meta }.
export const GET = conTokenApi(async (req) => {
  const paginacion = leerPaginacion(new URL(req.url));
  return respuestaJson(listaPaginable(formatoRiesgo(await listarEnRiesgo()), paginacion));
});

export const OPTIONS = responderOpciones;
