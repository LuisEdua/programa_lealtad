/**
 * Cliente de fakeapi.dev: descarga todas las páginas de un recurso.
 *
 * - Autenticación con `Authorization: Bearer <FAKEAPI_KEY>` (solo en el servidor;
 *   la key nunca se escribe en logs ni en errores).
 * - Paginación con `per_page=100` hasta `meta.total_pages`.
 * - Ante un 429 espera lo que indique `Retry-After` o `X-RateLimit-Reset` y
 *   reintenta. Si la espera es demasiado larga, se rinde con un error claro.
 * - Ante errores de red o 5xx reintenta con backoff exponencial (1 s, 2 s, 4 s).
 * - Cuenta cada request (incluidos los reintentos) para registrarlo en `sync_runs`.
 *
 * `fetch` y `esperar` se pueden reemplazar en las pruebas.
 */
export const URL_BASE = "https://fakeapi.dev/api/v1";
export const POR_PAGINA = 100;
const MAX_REINTENTOS = 4;
const ESPERA_MAXIMA_MS = 60_000; // más que esto no cabe en una función de Vercel
const TIMEOUT_MS = 20_000;

export type Recurso = "users" | "orders" | "payments" | "products";

export class ErrorFuente extends Error {}

type Dependencias = {
  apiKey: string;
  /** Momento (ms) en que hay que rendirse para no pasar el límite de la función. */
  fechaLimite?: number;
  fetch?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  ahora?: () => number;
};

export type EstadoLimite = { limite: number | null; restantes: number | null };

export class ClienteFakeApi {
  /** Requests hechos (incluye reintentos). */
  requests = 0;
  /** Último valor visto de los headers X-RateLimit-*. */
  limite: EstadoLimite = { limite: null, restantes: null };

  private apiKey: string;
  private fetch: typeof fetch;
  private esperar: (ms: number) => Promise<void>;
  private ahora: () => number;
  private fechaLimite: number;

  constructor(dependencias: Dependencias) {
    this.apiKey = dependencias.apiKey;
    this.fetch = dependencias.fetch ?? globalThis.fetch;
    this.esperar = dependencias.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.ahora = dependencias.ahora ?? Date.now;
    this.fechaLimite = dependencias.fechaLimite ?? Number.POSITIVE_INFINITY;
  }

  /** Descarga todas las páginas de un recurso y devuelve los registros tal cual (sin validar). */
  async descargarTodo(recurso: Recurso): Promise<unknown[]> {
    const registros: unknown[] = [];
    let pagina = 1;
    let totalPaginas = 1;
    do {
      const cuerpo = await this.pedirPagina(recurso, pagina);
      registros.push(...cuerpo.data);
      totalPaginas = cuerpo.meta.total_pages;
      pagina++;
    } while (pagina <= totalPaginas);
    return registros;
  }

  /** Pide una página, con reintentos. */
  private async pedirPagina(recurso: Recurso, pagina: number) {
    const url = `${URL_BASE}/${recurso}?page=${pagina}&per_page=${POR_PAGINA}`;

    for (let intento = 0; ; intento++) {
      if (this.ahora() > this.fechaLimite) {
        throw new ErrorFuente("Se acabó el tiempo de la función antes de terminar la descarga");
      }
      let respuesta: Response;
      try {
        this.requests++;
        respuesta = await this.fetch(url, {
          headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
      } catch {
        // Error de red o timeout: reintentar con backoff.
        if (intento >= MAX_REINTENTOS) throw new ErrorFuente(`Sin respuesta de /${recurso} página ${pagina}`);
        await this.esperar(this.backoff(intento));
        continue;
      }

      this.leerLimite(respuesta.headers);

      if (respuesta.status === 429) {
        if (intento >= MAX_REINTENTOS) throw new ErrorFuente("Límite de requests de fakeapi.dev agotado");
        const espera = this.esperaPor429(respuesta.headers, intento);
        if (espera > ESPERA_MAXIMA_MS) {
          throw new ErrorFuente(
            `Límite de requests de fakeapi.dev agotado; se libera en ${Math.ceil(espera / 60_000)} min`,
          );
        }
        await this.esperar(espera);
        continue;
      }

      if (respuesta.status >= 500) {
        if (intento >= MAX_REINTENTOS) throw new ErrorFuente(`fakeapi.dev respondió ${respuesta.status}`);
        await this.esperar(this.backoff(intento));
        continue;
      }

      if (!respuesta.ok) {
        // 401, 403, 404...: reintentar no ayuda.
        throw new ErrorFuente(`fakeapi.dev respondió ${respuesta.status} en /${recurso}`);
      }

      const cuerpo = (await respuesta.json()) as {
        data?: unknown;
        meta?: { total_pages?: unknown };
      };
      if (!Array.isArray(cuerpo.data) || typeof cuerpo.meta?.total_pages !== "number") {
        throw new ErrorFuente(`Respuesta inesperada de /${recurso} página ${pagina}`);
      }
      return { data: cuerpo.data, meta: { total_pages: cuerpo.meta.total_pages } };
    }
  }

  /** 1 s, 2 s, 4 s, 8 s... */
  private backoff(intento: number): number {
    return 1000 * 2 ** intento;
  }

  /**
   * Cuánto esperar tras un 429: primero `Retry-After` (segundos); si no viene,
   * hasta `X-RateLimit-Reset` (segundos Unix); si tampoco, backoff exponencial.
   */
  private esperaPor429(headers: Headers, intento: number): number {
    const retryAfter = Number(headers.get("retry-after"));
    if (Number.isFinite(retryAfter) && retryAfter > 0) return retryAfter * 1000;

    const reset = Number(headers.get("x-ratelimit-reset"));
    if (Number.isFinite(reset) && reset > 0) return Math.max(0, reset * 1000 - this.ahora());

    return this.backoff(intento);
  }

  private leerLimite(headers: Headers) {
    const numero = (nombre: string) => {
      const valor = headers.get(nombre);
      return valor === null || valor === "" ? null : Number(valor);
    };
    this.limite = {
      limite: numero("x-ratelimit-limit") ?? this.limite.limite,
      restantes: numero("x-ratelimit-remaining") ?? this.limite.restantes,
    };
  }
}
