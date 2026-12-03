import { Pool, type PoolClient } from "@neondatabase/serverless";

/**
 * Crea el pool de conexiones a Neon. Úsalo siempre en lugar de `new Pool(...)`.
 *
 * Si una conexión falla, el pool emite un evento "error". Sin quien lo atienda, Node
 * tumba el proceso e imprime el objeto completo, que incluye la cadena de conexión
 * CON la contraseña: terminaría en los logs (por ejemplo, los de Vercel). Aquí se
 * atiende y se registra solo el mensaje. La consulta que falló sigue rechazando su
 * promesa, así que el error se maneja donde se hizo la consulta.
 *
 * Sin alias "@/": también lo importan los scripts que Node ejecuta directo.
 */
export function crearPool(url: string): Pool {
  const pool = new Pool({ connectionString: url });
  const registrar = (error: unknown) =>
    console.error("Base de datos: error en una conexión:", error instanceof Error ? error.message : "desconocido");
  // Errores de conexiones inactivas en el pool...
  pool.on("error", registrar);
  // ...y de cada conexión mientras está en uso (por ejemplo, dentro de una transacción).
  pool.on("connect", (cliente: PoolClient) => cliente.on("error", registrar));
  return pool;
}
