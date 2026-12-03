/**
 * Recalcula los puntos y las cachés de TODOS los clientes a partir de lo guardado.
 * Corre dentro de la misma transacción que la sincronización.
 *
 *   1. Lee pagos y pedidos de la base y los agrupa por cliente.
 *   2. Aplica `calcularLealtad` (reglas puras) a cada cliente.
 *   3. Compara los movimientos calculados con los guardados y escribe solo las diferencias:
 *      inserta los nuevos, corrige los que cambiaron y borra los que ya no aplican
 *      (por ejemplo, un pago que pasó de succeeded a disputed).
 *   4. Actualiza las cachés de `clients` (puntos, nivel, gasto, última actividad) que cambiaron.
 *
 * Solo toca los movimientos `pago`, `reembolso` y `bono_orden_entregada`.
 * Los de `canje` y `devolucion` pertenecen a los canjes y nunca se leen ni se modifican aquí.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { enLotes, type Tx } from "@/db/lotes";
import { clients, orders, payments, pointMovements } from "@/db/schema";
import {
  calcularLealtad,
  TIPOS_DE_LA_FUENTE,
  type PagoGuardado,
  type PedidoGuardado,
} from "./reglas";

export type ConteoRecalculo = {
  movimientosInsertados: number;
  movimientosCorregidos: number;
  movimientosBorrados: number;
  clientesActualizados: number;
};

/** "123.45" (numeric de Postgres) → 12345 centavos. */
export function textoACentavos(texto: string): number {
  return Math.round(Number(texto) * 100);
}

/** 12345 centavos → "123.45", sin pasar por decimales de punto flotante. */
export function centavosATexto(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, "0")}`;
}

/** Agrupa una lista por client_id. */
function agruparPorCliente<T extends { clientId: number }>(filas: T[]): Map<number, T[]> {
  const grupos = new Map<number, T[]>();
  for (const fila of filas) {
    const grupo = grupos.get(fila.clientId) ?? [];
    grupo.push(fila);
    grupos.set(fila.clientId, grupo);
  }
  return grupos;
}

export async function recalcularLealtad(tx: Tx): Promise<ConteoRecalculo> {
  // 1. Leer lo guardado.
  const [listaClientes, listaPagos, listaPedidos, guardados] = await Promise.all([
    tx
      .select({
        id: clients.id,
        points: clients.points,
        level: clients.level,
        spend12m: clients.spend12m,
        lastActivityDate: clients.lastActivityDate,
      })
      .from(clients),
    tx
      .select({
        id: payments.id,
        clientId: payments.clientId,
        status: payments.status,
        mxnAmount: payments.mxnAmount,
        fecha: payments.localDate,
      })
      .from(payments),
    tx
      .select({
        id: orders.id,
        clientId: orders.clientId,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        fecha: orders.localDate,
      })
      .from(orders),
    tx
      .select({
        id: pointMovements.id,
        clientId: pointMovements.clientId,
        type: pointMovements.type,
        reference: pointMovements.reference,
        date: pointMovements.date,
        points: pointMovements.points,
      })
      .from(pointMovements)
      .where(inArray(pointMovements.type, [...TIPOS_DE_LA_FUENTE])),
  ]);

  const pagosPorCliente = agruparPorCliente(listaPagos);
  const pedidosPorCliente = agruparPorCliente(listaPedidos);

  // 2. Calcular cada cliente. `deseados` es el historial que DEBERÍA existir.
  type Deseado = { clientId: number; type: string; reference: string; date: string; points: number };
  const deseados = new Map<string, Deseado>(); // llave: "tipo|referencia", igual que el UNIQUE
  const cachesCambiadas: { id: number; points: number; level: string; spend: string; last: string | null }[] = [];

  for (const cliente of listaClientes) {
    const pagos: PagoGuardado[] = (pagosPorCliente.get(cliente.id) ?? []).map((p) => ({
      id: p.id,
      status: p.status,
      mxnCentavos: p.mxnAmount === null ? null : textoACentavos(p.mxnAmount),
      fecha: p.fecha,
    }));
    const pedidos: PedidoGuardado[] = pedidosPorCliente.get(cliente.id) ?? [];
    const lealtad = calcularLealtad(pagos, pedidos);

    for (const m of lealtad.movimientos) {
      deseados.set(`${m.tipo}|${m.referencia}`, {
        clientId: cliente.id,
        type: m.tipo,
        reference: m.referencia,
        date: m.fecha,
        points: m.puntos,
      });
    }

    const nueva = {
      id: cliente.id,
      points: lealtad.puntos,
      level: lealtad.nivel,
      spend: centavosATexto(lealtad.gasto12mCentavos),
      last: lealtad.ultimaActividad,
    };
    const igual =
      cliente.points === nueva.points &&
      cliente.level === nueva.level &&
      cliente.spend12m === nueva.spend &&
      cliente.lastActivityDate === nueva.last;
    if (!igual) cachesCambiadas.push(nueva);
  }

  // 3. Comparar con lo guardado.
  const aBorrar: number[] = [];
  const aCorregir: { id: number; fila: Deseado }[] = [];
  for (const g of guardados) {
    const fila = deseados.get(`${g.type}|${g.reference}`);
    if (!fila) {
      aBorrar.push(g.id);
    } else {
      if (fila.clientId !== g.clientId || fila.date !== g.date || fila.points !== g.points) {
        aCorregir.push({ id: g.id, fila });
      }
      deseados.delete(`${g.type}|${g.reference}`); // ya existe: lo que quede en `deseados` es nuevo
    }
  }
  const aInsertar = [...deseados.values()];

  for (const lote of enLotes(aBorrar)) {
    await tx.delete(pointMovements).where(inArray(pointMovements.id, lote));
  }
  // Las correcciones son raras (la fuente casi nunca cambia un pago viejo): una por una.
  for (const { id, fila } of aCorregir) {
    await tx
      .update(pointMovements)
      .set({ clientId: fila.clientId, date: fila.date, points: fila.points })
      .where(eq(pointMovements.id, id));
  }
  for (const lote of enLotes(aInsertar)) {
    await tx.insert(pointMovements).values(lote);
  }

  // 4. Cachés de clients: un UPDATE por lote con una tabla de valores.
  //    UPDATE clients SET ... FROM (VALUES (1, 100, 'Bronce', '0.00', null), ...) AS v WHERE clients.id = v.id
  for (const lote of enLotes(cachesCambiadas)) {
    const valores = sql.join(
      lote.map((c) => sql`(${c.id}::int, ${c.points}::int, ${c.level}, ${c.spend}::numeric, ${c.last}::date)`),
      sql`, `,
    );
    // Nombres escritos completos (clients.id): no dependemos de cómo Drizzle arme el SQL.
    await tx.execute(sql`
      update clients set
        points = v.points, level = v.level, spend_12m = v.spend, last_activity_date = v.last
      from (values ${valores}) as v(id, points, level, spend, last)
      where clients.id = v.id`);
  }

  return {
    movimientosInsertados: aInsertar.length,
    movimientosCorregidos: aCorregir.length,
    movimientosBorrados: aBorrar.length,
    clientesActualizados: cachesCambiadas.length,
  };
}
