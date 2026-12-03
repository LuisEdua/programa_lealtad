/**
 * Ayuda para que los componentes del navegador llamen a nuestras rutas /api.
 * Siempre devuelve { ok, datos } o { ok: false, error } con el mensaje del servidor.
 */
export type RespuestaApi<T> = { ok: true; datos: T } | { ok: false; error: string };

export async function llamarApi<T = unknown>(
  url: string,
  metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  cuerpo?: unknown,
): Promise<RespuestaApi<T>> {
  try {
    const respuesta = await fetch(url, {
      method: metodo,
      headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) return { ok: false, error: datos.error ?? `Error ${respuesta.status}` };
    return { ok: true, datos: datos as T };
  } catch {
    return { ok: false, error: "No se pudo conectar con el servidor" };
  }
}
