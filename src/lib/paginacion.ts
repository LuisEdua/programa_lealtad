/**
 * Paginación compartida, con el mismo formato de fakeapi.dev:
 *   meta = { total, page, per_page, total_pages, has_more }
 *
 * - APIs (`leerPaginacion`): `?page=N&per_page=M`. En /api/fidelizacion/* es OPCIONAL: sin
 *   parámetros la lista va completa, como pide la sección 6 del PDF.
 * - Páginas del panel (`numeroDePagina`): `?pagina=N`, tolerante (un valor raro → página 1).
 *
 * `paginar` recorta en memoria (listas ya calculadas completas, ≤ 1,000 clientes).
 * Las consultas grandes paginan en SQL con LIMIT/OFFSET y usan `crearMeta`.
 */
import { ErrorDeNegocio } from "@/lib/http";

export const POR_PAGINA_DEFECTO = 100;
export const POR_PAGINA_MAXIMO = 1000;

export type Paginacion = { page: number; perPage: number };

export type Meta = {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_more: boolean;
};

/** Entero positivo escrito solo con dígitos ("2"), o error 400. */
function enteroPositivo(nombre: string, texto: string): number {
  const n = /^\d{1,7}$/.test(texto) ? Number(texto) : 0;
  if (n < 1) throw new ErrorDeNegocio(`${nombre} debe ser un entero mayor o igual a 1`, 400);
  return n;
}

/** Lee `page` y `per_page` de la URL. null = no se pidió paginar. */
export function leerPaginacion(url: URL): Paginacion | null {
  const page = url.searchParams.get("page");
  const perPage = url.searchParams.get("per_page");
  if (page === null && perPage === null) return null;

  const p = page === null ? 1 : enteroPositivo("page", page);
  const pp = perPage === null ? POR_PAGINA_DEFECTO : enteroPositivo("per_page", perPage);
  if (pp > POR_PAGINA_MAXIMO) throw new ErrorDeNegocio(`per_page no puede pasar de ${POR_PAGINA_MAXIMO}`, 400);
  return { page: p, perPage: pp };
}

/** El `meta` de una página, sabiendo cuántos elementos hay en total. */
export function crearMeta(total: number, { page, perPage }: Paginacion): Meta {
  const totalPaginas = Math.ceil(total / perPage);
  return { total, page, per_page: perPage, total_pages: totalPaginas, has_more: page < totalPaginas };
}

/** Desde qué fila empieza la página (para OFFSET en SQL). */
export function desplazamiento({ page, perPage }: Paginacion): number {
  return (page - 1) * perPage;
}

/** Recorta la lista a la página pedida. Una página después de la última viene vacía. */
export function paginar<T>(lista: T[], p: Paginacion): { data: T[]; meta: Meta } {
  const inicio = desplazamiento(p);
  return { data: lista.slice(inicio, inicio + p.perPage), meta: crearMeta(lista.length, p) };
}

/** `?pagina=` de una página del panel: cualquier valor que no sea un entero ≥ 1 cuenta como 1. */
export function numeroDePagina(texto: string | string[] | undefined): number {
  const n = typeof texto === "string" && /^\d{1,7}$/.test(texto) ? Number(texto) : 1;
  return Math.max(n, 1);
}

/** Lista completa (sin paginación) o { data, meta } (con paginación). */
export function listaPaginable<T>(lista: T[], paginacion: Paginacion | null): T[] | { data: T[]; meta: Meta } {
  return paginacion ? paginar(lista, paginacion) : lista;
}
