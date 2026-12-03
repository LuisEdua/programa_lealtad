import { obtenerDetalleCliente } from "@/modules/clientes/consultas";
import { conTokenApi, respuestaJson, responderOpciones } from "@/modules/validacion/api";
import { formatoCliente } from "@/modules/validacion/formato";
import { leerPaginacion, paginar } from "@/lib/paginacion";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/fidelizacion/clientes/{id}  (Authorization: Bearer <token>)
// Opcional: ?page=N&per_page=M pagina los movimientos y agrega "movimientos_meta".
export const GET = conTokenApi<Ctx>(async (req, ctx) => {
  const { id } = await ctx.params;
  const paginacion = leerPaginacion(new URL(req.url)); // primero: un ?page inválido es 400
  const cliente = /^\d{1,9}$/.test(id) ? await obtenerDetalleCliente(Number(id)) : null;
  if (!cliente) return respuestaJson({ error: "Cliente no encontrado" }, 404);

  const datos = formatoCliente(cliente);
  if (!paginacion) return respuestaJson(datos);
  const { data, meta } = paginar(datos.movimientos, paginacion);
  return respuestaJson({ ...datos, movimientos: data, movimientos_meta: meta });
});

export const OPTIONS = responderOpciones;
