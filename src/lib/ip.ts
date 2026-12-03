import { isIP } from "node:net";

/**
 * IP del cliente a partir de los headers. En Vercel, `x-forwarded-for` trae
 * la IP real como primer valor. Si no es una IP válida devolvemos null, porque
 * la columna `inet` de Postgres rechazaría el texto.
 */
export function obtenerIp(headers: Headers): string | null {
  const candidata =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? headers.get("x-real-ip")?.trim();
  return candidata && isIP(candidata) ? candidata : null;
}
