import { leerVariable } from "@/lib/env";
import { respuestaDeError } from "@/lib/http";
import { secretosIguales } from "@/lib/secretos";
import { clientesParaApi, PAGINA_INICIAL } from "@/modules/clientes/api-clientes";
import { ejecutarSincronizacion } from "@/modules/sync/ejecutar";

// Vercel Hobby permite hasta 300 segundos por función.
export const maxDuration = 300;

/**
 * GET /api/cron/sync — lo llama Vercel Cron una vez al día (ver vercel.json).
 * Vercel manda `Authorization: Bearer <CRON_SECRET>` automáticamente; sin ese
 * header exacto se responde 401 y no se hace nada.
 */
export async function GET(req: Request) {
  const esperado = `Bearer ${leerVariable("CRON_SECRET")}`;
  if (!secretosIguales(req.headers.get("authorization") ?? "", esperado)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const resultado = await ejecutarSincronizacion({ origen: "cron" });
    if (resultado.status !== "success") return Response.json(resultado, { status: 502 });
    // Igual que el botón del panel: página 1 de los clientes con los puntos recién calculados.
    return Response.json({ ...resultado, clientes: await clientesParaApi(PAGINA_INICIAL, true) });
  } catch (error) {
    return respuestaDeError(error); // 409 si ya hay una en curso
  }
}
