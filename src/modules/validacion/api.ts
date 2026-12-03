/**
 * Protección de los endpoints de validación (/api/fidelizacion/*), sección 6 del PDF:
 *
 * - Exigen `Authorization: Bearer <token>` con un token generado en el panel.
 *   Sin token, o con uno inválido o revocado → 401.
 * - CORS abierto (`Access-Control-Allow-Origin: *`): el evaluador los consulta desde un
 *   navegador. No hay cookies de por medio, así que abrir el origen no expone sesiones.
 * - Responden `OPTIONS` (la "pregunta previa" del navegador) SIN pedir token: el navegador
 *   nunca manda el header Authorization en esa petición.
 */
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { apiTokens } from "@/db/schema";
import { respuestaDeError } from "@/lib/http";
import { hashToken } from "@/modules/auth/tokens";

export const ENCABEZADOS_CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400", // el navegador recuerda la respuesta de OPTIONS un día
};

/** JSON con CORS y sin caché (los datos cambian con cada sincronización). */
export function respuestaJson(datos: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(datos, {
    status,
    headers: { ...ENCABEZADOS_CORS, "Cache-Control": "no-store", ...extra },
  });
}

/** Respuesta a la petición OPTIONS (preflight). */
export function responderOpciones(): Response {
  return new Response(null, { status: 204, headers: ENCABEZADOS_CORS });
}

/** "Bearer abc" → "abc". La palabra Bearer no distingue mayúsculas. null si no viene bien formado. */
export function extraerBearer(header: string | null): string | null {
  const coincidencia = header?.match(/^Bearer[ ]+(\S+)[ ]*$/i);
  return coincidencia ? coincidencia[1]! : null;
}

/** Busca el token por su SHA-256 entre los no revocados. Devuelve su id o null. */
export async function verificarTokenApi(token: string): Promise<number | null> {
  const db = getDb();
  const [fila] = await db
    .select({ id: apiTokens.id })
    .from(apiTokens)
    .where(and(eq(apiTokens.tokenHash, hashToken(token)), isNull(apiTokens.revokedAt)))
    .limit(1);
  if (!fila) return null;
  // El panel muestra cuándo se usó cada token por última vez.
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, fila.id));
  return fila.id;
}

/**
 * Envuelve un handler GET: 401 sin token o con uno inválido; si el handler falla,
 * responde el error (sin detalles internos). Todas las respuestas llevan CORS.
 */
export function conTokenApi<Ctx>(handler: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const token = extraerBearer(req.headers.get("authorization"));
    if (!token || (await verificarTokenApi(token)) === null) {
      return respuestaJson({ error: "Token inválido o ausente" }, 401, { "WWW-Authenticate": "Bearer" });
    }
    try {
      return await handler(req, ctx);
    } catch (error) {
      const r = respuestaDeError(error);
      return respuestaJson(await r.json(), r.status);
    }
  };
}
