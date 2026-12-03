import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { leerVariable } from "@/lib/env";
import * as schema from "./schema";

/**
 * Conexión a Postgres (Neon) con Drizzle.
 *
 * Usamos Pool (WebSocket) y no el driver HTTP porque el canje necesita
 * transacciones reales (BEGIN ... COMMIT) con varias consultas.
 * Node 22+ ya trae WebSocket, así que no hace falta configurar nada más.
 */
function crearDb() {
  const pool = new Pool({ connectionString: leerVariable("DATABASE_URL") });
  return drizzle({ client: pool, schema });
}

// Una sola instancia por proceso; se crea la primera vez que se usa.
let instancia: ReturnType<typeof crearDb> | undefined;

export function getDb() {
  instancia ??= crearDb();
  return instancia;
}
