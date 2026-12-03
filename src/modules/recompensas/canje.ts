/**
 * Canjes: crear, cancelar, entregar y aplicar cupón. Todo en transacciones.
 *
 * Concurrencia ("si dos clientes canjean la última unidad al mismo tiempo, solo uno
 * debe lograrlo, y el saldo nunca puede quedar negativo"):
 *
 *   1. SELECT ... FOR UPDATE sobre la cuenta de portal del cliente → dos canjes del MISMO
 *      cliente van en fila, así el segundo ve el saldo ya descontado.
 *   2. SELECT ... FOR UPDATE sobre la recompensa → dos canjes de la MISMA recompensa van
 *      en fila, así el segundo ve el stock ya descontado.
 *
 * Siempre se bloquea en ese orden (cliente y luego recompensa) para que dos transacciones
 * nunca se esperen una a la otra en círculo (deadlock).
 */
import { and, count, desc, eq, ne, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import type { Tx } from "@/db/lotes";
import { clients, coupons, pointMovements, portalAccounts, redemptions, rewards } from "@/db/schema";
import { ErrorDeNegocio } from "@/lib/http";
import { hoyEnMexico } from "@/modules/puntos/fechas";
import type { Nivel } from "@/modules/puntos/reglas";
import {
  estadoCupon,
  generarCodigoCupon,
  motivoParaNoCancelar,
  motivoParaNoCanjear,
  venceEl,
  type EstadoCupon,
} from "./reglas-canje";

/** Bloquea al cliente (su cuenta de portal) hasta que termine la transacción. */
async function bloquearCliente(tx: Tx, clientId: number): Promise<void> {
  const [cuenta] = await tx
    .select({ id: portalAccounts.id })
    .from(portalAccounts)
    .where(eq(portalAccounts.clientId, clientId))
    .for("update");
  if (!cuenta) throw new ErrorDeNegocio("Cliente no encontrado", 404);
}

/** Puntos disponibles = suma de TODOS los movimientos (ganados − canjeados + devueltos). */
async function puntosDisponibles(tx: Tx, clientId: number): Promise<number> {
  const [fila] = await tx
    .select({ total: sum(pointMovements.points) })
    .from(pointMovements)
    .where(eq(pointMovements.clientId, clientId));
  return Number(fila?.total ?? 0);
}

export type ResultadoCanje = {
  canjeId: number;
  status: "pending" | "coupon_issued";
  puntos: number;
  cupon: { codigo: string; venceEl: string } | null;
};

/**
 * Canjea una recompensa para el cliente de la sesión. Todo o nada: descuenta el stock,
 * crea el canje, registra el movimiento `canje` negativo y, si es descuento, emite el cupón.
 */
export async function canjear(clientId: number, rewardId: number): Promise<ResultadoCanje> {
  const hoy = hoyEnMexico();

  return getDb().transaction(async (tx) => {
    await bloquearCliente(tx, clientId);

    const [recompensa] = await tx.select().from(rewards).where(eq(rewards.id, rewardId)).for("update");
    if (!recompensa) throw new ErrorDeNegocio("Recompensa no encontrada", 404);

    const [cliente] = await tx.select({ level: clients.level }).from(clients).where(eq(clients.id, clientId));
    const [previos] = await tx
      .select({ total: count() })
      .from(redemptions)
      .where(
        and(
          eq(redemptions.clientId, clientId),
          eq(redemptions.rewardId, rewardId),
          ne(redemptions.status, "cancelled"),
        ),
      );

    const motivo = motivoParaNoCanjear({
      recompensa: { ...recompensa, minLevel: recompensa.minLevel as Nivel },
      nivelCliente: (cliente?.level ?? "Bronce") as Nivel,
      puntosDisponibles: await puntosDisponibles(tx, clientId),
      canjesPrevios: previos?.total ?? 0,
    });
    if (motivo) throw new ErrorDeNegocio(motivo, 409);

    if (recompensa.stock !== null) {
      await tx
        .update(rewards)
        .set({ stock: sql`${rewards.stock} - 1`, updatedAt: new Date() })
        .where(eq(rewards.id, rewardId));
    }

    const esDescuento = recompensa.type === "discount";
    const [canje] = await tx
      .insert(redemptions)
      .values({
        clientId,
        rewardId,
        points: recompensa.pointsRequired,
        status: esDescuento ? "coupon_issued" : "pending",
      })
      .returning({ id: redemptions.id });

    await tx.insert(pointMovements).values({
      clientId,
      date: hoy,
      type: "canje",
      reference: `canje:${canje!.id}`,
      points: -recompensa.pointsRequired,
    });

    let cupon: ResultadoCanje["cupon"] = null;
    if (esDescuento) {
      // 31^8 ≈ 850 mil millones de códigos: un choque es casi imposible, y si pasa,
      // el UNIQUE de `code` hace fallar toda la transacción (no queda nada a medias).
      cupon = { codigo: generarCodigoCupon(), venceEl: venceEl(hoy, recompensa.validityDays ?? 1) };
      await tx.insert(coupons).values({
        redemptionId: canje!.id,
        clientId,
        rewardId,
        code: cupon.codigo,
        expiresAt: cupon.venceEl,
      });
    }

    return {
      canjeId: canje!.id,
      status: esDescuento ? "coupon_issued" : "pending",
      puntos: recompensa.pointsRequired,
      cupon,
    };
  });
}

/**
 * Cancela un canje (equipo interno): devuelve el stock, cancela el cupón y registra
 * un movimiento `devolucion` positivo por los mismos puntos.
 */
export async function cancelarCanje(canjeId: number): Promise<void> {
  const hoy = hoyEnMexico();
  const db = getDb();

  const [inicial] = await db
    .select({ clientId: redemptions.clientId })
    .from(redemptions)
    .where(eq(redemptions.id, canjeId));
  if (!inicial) throw new ErrorDeNegocio("Canje no encontrado", 404);

  await db.transaction(async (tx) => {
    await bloquearCliente(tx, inicial.clientId);

    const [canje] = await tx.select().from(redemptions).where(eq(redemptions.id, canjeId)).for("update");
    const [cupon] = await tx.select().from(coupons).where(eq(coupons.redemptionId, canjeId)).for("update");
    const motivo = motivoParaNoCancelar(canje!.status, cupon ? estadoCupon(cupon.status, cupon.expiresAt, hoy) : null);
    if (motivo) throw new ErrorDeNegocio(motivo, 409);

    await tx
      .update(redemptions)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(redemptions.id, canjeId));

    // Devolver el stock (si la recompensa tiene stock finito). Bloquea la recompensa,
    // en el mismo orden que `canjear`: primero cliente, luego recompensa.
    const [recompensa] = await tx
      .select({ stock: rewards.stock })
      .from(rewards)
      .where(eq(rewards.id, canje!.rewardId))
      .for("update");
    if (recompensa?.stock !== null && recompensa?.stock !== undefined) {
      await tx
        .update(rewards)
        .set({ stock: sql`${rewards.stock} + 1`, updatedAt: new Date() })
        .where(eq(rewards.id, canje!.rewardId));
    }

    if (cupon) {
      await tx.update(coupons).set({ status: "cancelled", updatedAt: new Date() }).where(eq(coupons.id, cupon.id));
    }

    await tx.insert(pointMovements).values({
      clientId: canje!.clientId,
      date: hoy,
      type: "devolucion",
      reference: `canje:${canjeId}`,
      points: canje!.points,
    });
  });
}

/** Marca como entregado un canje de producto pendiente. */
export async function entregarCanje(canjeId: number): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [canje] = await tx
      .select({ status: redemptions.status })
      .from(redemptions)
      .where(eq(redemptions.id, canjeId))
      .for("update");
    if (!canje) throw new ErrorDeNegocio("Canje no encontrado", 404);
    if (canje.status !== "pending") throw new ErrorDeNegocio("Solo se entregan canjes pendientes de entrega.", 409);
    await tx
      .update(redemptions)
      .set({ status: "delivered", updatedAt: new Date() })
      .where(eq(redemptions.id, canjeId));
  });
}

/**
 * Aplica (marca como usado) un cupón vigente, buscado por su código. Sirve igual para los
 * cupones de un canje y para los de regalo (estos no tienen canje: `canjeId` es null).
 */
export async function aplicarCupon(codigo: string): Promise<{ cuponId: number; canjeId: number | null }> {
  const hoy = hoyEnMexico();
  return getDb().transaction(async (tx) => {
    const [cupon] = await tx
      .select()
      .from(coupons)
      .where(eq(coupons.code, codigo.trim().toUpperCase()))
      .for("update");
    if (!cupon) throw new ErrorDeNegocio("No existe un cupón con ese código.", 404);

    const estado = estadoCupon(cupon.status, cupon.expiresAt, hoy);
    const mensajes: Record<Exclude<EstadoCupon, "active">, string> = {
      used: "El cupón ya se usó.",
      expired: `El cupón venció el ${cupon.expiresAt}.`,
      cancelled: "El cupón está cancelado.",
    };
    if (estado !== "active") throw new ErrorDeNegocio(mensajes[estado], 409);

    await tx
      .update(coupons)
      .set({ status: "used", usedAt: new Date(), updatedAt: new Date() })
      .where(eq(coupons.id, cupon.id));
    return { cuponId: cupon.id, canjeId: cupon.redemptionId };
  });
}

/**
 * Guarda como "expired" los cupones activos cuya fecha ya pasó. Corre en la sincronización
 * diaria. Aunque no corra, `estadoCupon` ya los trata como vencidos al leer.
 */
export async function vencerCupones(): Promise<number> {
  const filas = await getDb()
    .update(coupons)
    .set({ status: "expired", updatedAt: new Date() })
    .where(and(eq(coupons.status, "active"), sql`${coupons.expiresAt} < ${hoyEnMexico()}`))
    .returning({ id: coupons.id });
  return filas.length;
}

// ───────────── Lecturas ─────────────

export type CanjeVista = {
  id: number;
  clientId: number;
  clienteNombre: string;
  recompensa: string;
  tipo: string;
  puntos: number;
  status: string;
  creado: Date;
  cupon: { codigo: string; venceEl: string; estado: EstadoCupon } | null;
};

/**
 * Canjes con su recompensa y cupón. Con `clientId` solo los de ese cliente (portal);
 * sin él, los últimos de todos (panel).
 */
export async function listarCanjes(filtro: { clientId?: number; limite?: number } = {}): Promise<CanjeVista[]> {
  const hoy = hoyEnMexico();
  const filas = await getDb()
    .select({
      id: redemptions.id,
      clientId: redemptions.clientId,
      clienteNombre: clients.name,
      recompensa: rewards.name,
      tipo: rewards.type,
      puntos: redemptions.points,
      status: redemptions.status,
      creado: redemptions.createdAt,
      codigo: coupons.code,
      cuponStatus: coupons.status,
      venceEl: coupons.expiresAt,
    })
    .from(redemptions)
    .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
    .innerJoin(clients, eq(clients.id, redemptions.clientId))
    .leftJoin(coupons, eq(coupons.redemptionId, redemptions.id))
    .where(filtro.clientId === undefined ? undefined : eq(redemptions.clientId, filtro.clientId))
    .orderBy(desc(redemptions.createdAt), desc(redemptions.id))
    .limit(filtro.limite ?? 200);

  return filas.map(({ codigo, cuponStatus, venceEl: vence, ...resto }) => ({
    ...resto,
    cupon:
      codigo && cuponStatus && vence
        ? { codigo, venceEl: vence, estado: estadoCupon(cuponStatus, vence, hoy) }
        : null,
  }));
}
