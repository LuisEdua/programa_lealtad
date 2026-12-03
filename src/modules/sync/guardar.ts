/**
 * Escritura idempotente en la base: upserts por el id de la fuente.
 *
 * - INSERT ... ON CONFLICT (id) DO UPDATE: si el id ya existe se actualiza; si no, se inserta.
 *   Correr la sincronización dos veces deja exactamente los mismos datos.
 * - El UPDATE solo ocurre si algún campo cambió (`IS DISTINCT FROM`), así contamos
 *   cuántos registros cambiaron de verdad y no reescribimos filas iguales.
 * - Nunca se borra nada: si un registro desaparece de la fuente, se conserva.
 * - Canjes, cupones y movimientos de canje no se tocan aquí.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, orders, payments, portalAccounts } from "@/db/schema";
import type { ClienteNormalizado, PagoNormalizado, PedidoNormalizado } from "./normalizar";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Postgres acepta hasta 65,535 parámetros por consulta; 500 filas por lote queda muy por debajo.
const TAMANO_LOTE = 500;

function enLotes<T>(filas: T[]): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < filas.length; i += TAMANO_LOTE) lotes.push(filas.slice(i, i + TAMANO_LOTE));
  return lotes;
}

export type ConteoEscritura = {
  clientes: number; // insertados o actualizados
  cuentasPortalCreadas: number;
  pedidos: number;
  pagos: number;
};

export async function guardarDatos(
  tx: Tx,
  datos: { clientes: ClienteNormalizado[]; pedidos: PedidoNormalizado[]; pagos: PagoNormalizado[] },
): Promise<ConteoEscritura> {
  const conteo: ConteoEscritura = { clientes: 0, cuentasPortalCreadas: 0, pedidos: 0, pagos: 0 };

  // 1. Clientes. Las cachés (level, points, spend_12m...) no se tocan: las calcula el motor de puntos.
  for (const lote of enLotes(datos.clientes)) {
    const escritos = await tx
      .insert(clients)
      .values(lote)
      .onConflictDoUpdate({
        target: clients.id,
        set: {
          name: sql`excluded.name`,
          email: sql`excluded.email`,
          phone: sql`excluded.phone`,
          dob: sql`excluded.dob`,
          sourceCreatedAt: sql`excluded.source_created_at`,
          updatedAt: sql`now()`,
        },
        setWhere: sql`("clients"."name", "clients"."email", "clients"."phone", "clients"."dob", "clients"."source_created_at")
          is distinct from (excluded.name, excluded.email, excluded.phone, excluded.dob, excluded.source_created_at)`,
      })
      .returning({ id: clients.id });
    conteo.clientes += escritos.length;
  }

  // 2. Una cuenta de portal por cliente, en estado "no_access". Si ya existe no se toca
  //    (así una re-sincronización no le quita el acceso a nadie).
  for (const lote of enLotes(datos.clientes)) {
    const creadas = await tx
      .insert(portalAccounts)
      .values(lote.map((c) => ({ clientId: c.id })))
      .onConflictDoNothing({ target: portalAccounts.clientId })
      .returning({ id: portalAccounts.id });
    conteo.cuentasPortalCreadas += creadas.length;
  }

  // 3. Pedidos (antes que los pagos, porque payments.order_id apunta a orders).
  for (const lote of enLotes(datos.pedidos)) {
    const escritos = await tx
      .insert(orders)
      .values(lote)
      .onConflictDoUpdate({
        target: orders.id,
        set: {
          clientId: sql`excluded.client_id`,
          status: sql`excluded.status`,
          paymentStatus: sql`excluded.payment_status`,
          total: sql`excluded.total`,
          localDate: sql`excluded.local_date`,
          sourceCreatedAt: sql`excluded.source_created_at`,
        },
        setWhere: sql`("orders"."client_id", "orders"."status", "orders"."payment_status", "orders"."total", "orders"."local_date", "orders"."source_created_at")
          is distinct from (excluded.client_id, excluded.status, excluded.payment_status, excluded.total, excluded.local_date, excluded.source_created_at)`,
      })
      .returning({ id: orders.id });
    conteo.pedidos += escritos.length;
  }

  // 4. Pagos.
  for (const lote of enLotes(datos.pagos)) {
    const escritos = await tx
      .insert(payments)
      .values(lote)
      .onConflictDoUpdate({
        target: payments.id,
        set: {
          clientId: sql`excluded.client_id`,
          orderId: sql`excluded.order_id`,
          amount: sql`excluded.amount`,
          currency: sql`excluded.currency`,
          mxnAmount: sql`excluded.mxn_amount`,
          status: sql`excluded.status`,
          localDate: sql`excluded.local_date`,
          sourcePaidAt: sql`excluded.source_paid_at`,
        },
        setWhere: sql`("payments"."client_id", "payments"."order_id", "payments"."amount", "payments"."currency", "payments"."mxn_amount", "payments"."status", "payments"."local_date", "payments"."source_paid_at")
          is distinct from (excluded.client_id, excluded.order_id, excluded.amount, excluded.currency, excluded.mxn_amount, excluded.status, excluded.local_date, excluded.source_paid_at)`,
      })
      .returning({ id: payments.id });
    conteo.pagos += escritos.length;
  }

  return conteo;
}
