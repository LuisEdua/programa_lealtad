/**
 * Orquesta una sincronización completa y la registra en `sync_runs`.
 *
 *   1. Marca como fallidas las corridas "colgadas" (una función que Vercel mató).
 *   2. Inserta la corrida en estado "running". El índice único parcial impide que
 *      haya dos a la vez: si ya hay una, responde 409.
 *   3. Descarga /users, /orders y /payments (todas las páginas).
 *   4. Normaliza, guarda y recalcula los puntos en UNA transacción: o se guarda completo o nada.
 *   5. Cierra la corrida con fin, requests, resultado y resumen.
 *
 * Primero se descarga todo y después se escribe: si la descarga falla a la mitad,
 * la base queda exactamente como estaba.
 */
import { errorParaLog } from "@/lib/error-seguro";
import { and, eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { syncRuns } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerVariable } from "@/lib/env";
import { ErrorDeNegocio } from "@/lib/http";
import { ClienteFakeApi, ErrorFuente } from "./cliente-fakeapi";
import { recalcularLealtad } from "@/modules/puntos/recalcular";
import { vencerCupones } from "@/modules/recompensas/canje";
import { guardarDatos } from "./guardar";
import { normalizarTodo } from "./normalizar";

// Vercel Hobby corta las funciones a los 300 s. Dejamos margen para escribir en la base.
export const DURACION_MAXIMA_S = 300;
const TIEMPO_DESCARGA_MS = 200_000;
// Una corrida "running" más vieja que esto ya no puede seguir viva.
const CORRIDA_COLGADA_MS = 10 * 60 * 1000;

export type Origen = "cron" | "manual";

export type ResultadoSync = {
  id: number;
  status: "success" | "failed";
  requests: number;
  duracionMs: number;
  resumen: Record<string, unknown>;
};

function esDuplicado(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function ejecutarSincronizacion(opciones: {
  origen: Origen;
  usuarioId?: number;
  ip?: string | null;
}): Promise<ResultadoSync> {
  const db = getDb();
  const inicio = Date.now();

  // 1. Liberar corridas colgadas.
  await db
    .update(syncRuns)
    .set({
      status: "failed",
      finishedAt: sql`now()`,
      summary: { error: "Interrumpida: la función terminó antes de cerrar la corrida" },
    })
    .where(and(eq(syncRuns.status, "running"), lt(syncRuns.startedAt, new Date(inicio - CORRIDA_COLGADA_MS))));

  // 2. Registrar la corrida (o rechazar si ya hay una en curso).
  let id: number;
  try {
    const [fila] = await db
      .insert(syncRuns)
      .values({ source: opciones.origen, startedBy: opciones.usuarioId ?? null, status: "running" })
      .returning({ id: syncRuns.id });
    id = fila!.id;
  } catch (error) {
    if (esDuplicado(error)) throw new ErrorDeNegocio("Ya hay una sincronización en curso", 409);
    throw error;
  }

  const cliente = new ClienteFakeApi({
    apiKey: leerVariable("FAKEAPI_KEY"),
    fechaLimite: inicio + TIEMPO_DESCARGA_MS,
  });

  let status: ResultadoSync["status"];
  let resumen: Record<string, unknown>;
  try {
    // 3. Descargar los tres recursos en paralelo (cada uno pagina en orden).
    //    fakeapi.dev tarda entre 0.6 y 1.7 s por página; en serie eran 65–128 s.
    const [users, orders, payments] = await Promise.all([
      cliente.descargarTodo("users"),
      cliente.descargarTodo("orders"),
      cliente.descargarTodo("payments"),
    ]);
    const crudos = { users, orders, payments };
    const descargaMs = Date.now() - inicio;

    // 4. Normalizar y guardar en una sola transacción.
    const normalizado = normalizarTodo(crudos);
    // En la misma transacción se recalculan los puntos: nunca quedan datos nuevos con puntos viejos.
    const { escritos, recalculo } = await db.transaction(async (tx) => ({
      escritos: await guardarDatos(tx, normalizado),
      recalculo: await recalcularLealtad(tx),
    }));

    // Los cupones activos cuya fecha ya pasó quedan "expired" (no devuelven puntos).
    const cuponesVencidos = await vencerCupones();

    status = "success";
    resumen = {
      recibidos: { users: crudos.users.length, orders: crudos.orders.length, payments: crudos.payments.length },
      validos: {
        clientes: normalizado.clientes.length,
        pedidos: normalizado.pedidos.length,
        pagos: normalizado.pagos.length,
      },
      insertadosOActualizados: escritos,
      puntos: recalculo,
      cuponesVencidos,
      descartados: normalizado.reporte.descartados,
      corregidos: normalizado.reporte.corregidos,
      ejemplos: normalizado.reporte.ejemplos,
      limiteFakeApi: cliente.limite,
      descargaMs,
    };
  } catch (error) {
    status = "failed";
    // Solo mensajes nuestros: nunca detalles internos ni la API key.
    resumen = {
      error: error instanceof ErrorFuente ? error.message : "Error inesperado al sincronizar",
      limiteFakeApi: cliente.limite,
    };
    if (!(error instanceof ErrorFuente)) console.error("Sincronización fallida:", errorParaLog(error));
  }

  // 5. Cerrar la corrida.
  const duracionMs = Date.now() - inicio;
  await db
    .update(syncRuns)
    .set({ status, finishedAt: sql`now()`, requests: cliente.requests, summary: { ...resumen, duracionMs } })
    .where(eq(syncRuns.id, id));

  await registrarAuditoria({
    actorType: opciones.origen === "cron" ? "system" : "internal",
    actorId: opciones.usuarioId ?? null,
    action: "sincronizar",
    target: `sync_run:${id}`,
    detail: { origen: opciones.origen, status, requests: cliente.requests },
    ip: opciones.ip ?? null,
  });

  return { id, status, requests: cliente.requests, duracionMs, resumen };
}
