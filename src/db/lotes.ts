/**
 * Ayudantes para escribir muchas filas dentro de una transacción.
 */
import type { getDb } from "./index";

type Db = ReturnType<typeof getDb>;
/** La transacción que recibe `db.transaction((tx) => ...)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Postgres acepta hasta 65,535 parámetros por consulta; 500 filas por lote queda muy por debajo.
const TAMANO_LOTE = 500;

/** Parte una lista en lotes de 500. */
export function enLotes<T>(filas: T[]): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < filas.length; i += TAMANO_LOTE) lotes.push(filas.slice(i, i + TAMANO_LOTE));
  return lotes;
}
