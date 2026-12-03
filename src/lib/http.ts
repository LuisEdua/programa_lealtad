/**
 * Utilidades para las rutas de la API: errores de negocio y lectura del cuerpo.
 */
import { errorParaLog } from "./error-seguro";
import type { z } from "zod";

/**
 * Error esperado (regla de negocio o dato inválido) con su código HTTP.
 * Su mensaje se muestra tal cual al usuario, así que debe ser claro y en español.
 */
export class ErrorDeNegocio extends Error {
  status: number;

  constructor(mensaje: string, status = 400) {
    super(mensaje);
    this.status = status;
  }
}

/** ¿Es una violación de UNIQUE de Postgres (código 23505)? Drizzle la envuelve en `cause`. */
function esDuplicado(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Convierte cualquier error en una respuesta JSON. Los inesperados no revelan detalles. */
export function respuestaDeError(error: unknown): Response {
  if (error instanceof ErrorDeNegocio) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (esDuplicado(error)) {
    return Response.json({ error: "Ya existe un registro con ese valor" }, { status: 409 });
  }
  console.error(errorParaLog(error)); // a los logs, sin contraseñas ni parámetros de consultas
  return Response.json({ error: "Ocurrió un error inesperado" }, { status: 500 });
}

/** Lee el JSON del cuerpo y lo valida. Si no cumple, lanza un 400 con el primer motivo. */
export async function leerCuerpo<T extends z.ZodType>(req: Request, esquema: T): Promise<z.infer<T>> {
  const resultado = esquema.safeParse(await req.json().catch(() => null));
  if (!resultado.success) {
    const problema = resultado.error.issues[0];
    const campo = problema?.path.join(".");
    throw new ErrorDeNegocio(campo ? `${campo}: ${problema?.message}` : "Datos inválidos", 400);
  }
  return resultado.data;
}

/** Convierte el `[id]` de la URL en número entero positivo, o lanza 404. */
export function leerId(valor: string): number {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorDeNegocio("No encontrado", 404);
  return id;
}
