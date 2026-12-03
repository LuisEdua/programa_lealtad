/**
 * Cupones de regalo: el equipo interno envía, de una vez, un cupón de descuento a todos
 * los clientes de una lista (en riesgo o de cumpleaños). No cuestan puntos ni crean un canje.
 *
 * - El descuento sale de una recompensa de tipo "discount" del catálogo (su valor, compra
 *   mínima y vigencia). No descuenta su stock: el stock es para los canjes con puntos.
 * - La lista la arma el servidor (listarEnRiesgo / listarCumpleanos); nunca llegan ids del navegador.
 * - No se duplica: quien ya tiene un cupón de regalo VIGENTE de la misma lista se omite.
 *   Así, oprimir el botón dos veces no regala dos cupones.
 * - Cada cupón se imprime en el log del servidor (en Vercel: Logs). Solo id del cliente,
 *   código y vencimiento; el correo del cliente no va al log.
 */
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { coupons, rewards } from "@/db/schema";
import { ErrorDeNegocio } from "@/lib/http";
import { hoyEnMexico } from "@/modules/puntos/fechas";
import { generarCodigoCupon, venceEl } from "./reglas-canje";

export const ORIGENES_REGALO = ["riesgo", "cumpleanos"] as const;
export type OrigenRegalo = (typeof ORIGENES_REGALO)[number];

export type CuponNuevo = { clientId: number; codigo: string; venceEl: string };

/**
 * Regla pura: a quién se le crea cupón y con qué código. Omite repetidos de la lista
 * y a quien ya tiene uno vigente de esta misma lista.
 */
export function planearRegalos(datos: {
  clientIds: number[];
  yaTienen: Set<number>;
  hoy: string;
  diasVigencia: number;
  generarCodigo?: () => string;
}): CuponNuevo[] {
  const generar = datos.generarCodigo ?? generarCodigoCupon;
  const vence = venceEl(datos.hoy, datos.diasVigencia);
  const destinatarios = [...new Set(datos.clientIds)].filter((id) => !datos.yaTienen.has(id));
  return destinatarios.map((clientId) => ({ clientId, codigo: generar(), venceEl: vence }));
}

export type ResultadoRegalos = {
  recompensa: string;
  enLista: number; // clientes en la lista
  enviados: number; // cupones creados ahora
  omitidos: number; // ya tenían uno vigente de esta lista
  venceEl: string | null;
};

/** Crea los cupones de regalo para `clientIds` (la lista ya calculada por el servidor). */
export async function enviarCuponesDeRegalo(datos: {
  origen: OrigenRegalo;
  rewardId: number;
  clientIds: number[];
}): Promise<ResultadoRegalos> {
  const hoy = hoyEnMexico();

  const resultado = await getDb().transaction(async (tx) => {
    // Un solo envío a la vez por lista: si alguien oprime el botón dos veces, el segundo
    // espera aquí y luego ve los cupones del primero (y los omite).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`regalos:${datos.origen}`}))`);

    const [recompensa] = await tx.select().from(rewards).where(eq(rewards.id, datos.rewardId));
    if (!recompensa) throw new ErrorDeNegocio("Recompensa no encontrada", 404);
    if (recompensa.type !== "discount") throw new ErrorDeNegocio("Elige una recompensa de tipo descuento.", 400);
    if (!recompensa.isActive) throw new ErrorDeNegocio("Esa recompensa está inactiva.", 409);

    // Quién ya tiene un cupón de regalo vigente de esta lista (activo y sin vencer).
    const vigentes =
      datos.clientIds.length === 0
        ? []
        : await tx
            .select({ clientId: coupons.clientId })
            .from(coupons)
            .where(
              and(
                eq(coupons.origin, datos.origen),
                eq(coupons.status, "active"),
                gte(coupons.expiresAt, hoy),
                inArray(coupons.clientId, datos.clientIds),
              ),
            );

    const nuevos = planearRegalos({
      clientIds: datos.clientIds,
      yaTienen: new Set(vigentes.map((v) => v.clientId)),
      hoy,
      diasVigencia: recompensa.validityDays ?? 1,
    });

    // Una sola inserción (la lista más grande, riesgo, son ~300 filas). Si un código chocara
    // con uno existente, el UNIQUE hace fallar toda la transacción: no queda nada a medias.
    if (nuevos.length > 0) {
      await tx.insert(coupons).values(
        nuevos.map((c) => ({
          clientId: c.clientId,
          rewardId: recompensa.id,
          origin: datos.origen,
          code: c.codigo,
          expiresAt: c.venceEl,
        })),
      );
    }
    return { recompensa: recompensa.name, nuevos };
  });

  // Se imprime después del commit: solo lo que de verdad quedó guardado.
  for (const c of resultado.nuevos) {
    console.log(`Cupón de regalo (${datos.origen}): cliente #${c.clientId} → ${c.codigo}, vence ${c.venceEl}`);
  }
  const enLista = new Set(datos.clientIds).size;
  console.log(
    `Cupones de regalo (${datos.origen}) con "${resultado.recompensa}": ${resultado.nuevos.length} enviados, ` +
      `${enLista - resultado.nuevos.length} ya tenían uno vigente.`,
  );

  return {
    recompensa: resultado.recompensa,
    enLista,
    enviados: resultado.nuevos.length,
    omitidos: enLista - resultado.nuevos.length,
    venceEl: resultado.nuevos[0]?.venceEl ?? null,
  };
}

/** Recompensas que se pueden regalar: descuentos activos (para el selector del panel). */
export async function descuentosParaRegalar(): Promise<{ id: number; name: string; validityDays: number | null }[]> {
  return getDb()
    .select({ id: rewards.id, name: rewards.name, validityDays: rewards.validityDays })
    .from(rewards)
    .where(and(eq(rewards.type, "discount"), eq(rewards.isActive, true)))
    .orderBy(rewards.name);
}

export type CuponRegaloVista = {
  id: number;
  origen: string;
  recompensa: string;
  discountType: string | null;
  discountValue: string | null;
  minPurchase: string | null;
  codigo: string;
  venceEl: string;
  status: string;
  creado: Date;
};

/** Cupones de regalo de UN cliente (portal y ficha del panel). Siempre filtra por su id. */
export async function listarCuponesDeRegalo(clientId: number): Promise<CuponRegaloVista[]> {
  const filas = await getDb()
    .select({
      id: coupons.id,
      origen: coupons.origin,
      recompensa: rewards.name,
      discountType: rewards.discountType,
      discountValue: rewards.discountValue,
      minPurchase: rewards.minPurchase,
      codigo: coupons.code,
      venceEl: coupons.expiresAt,
      status: coupons.status,
      creado: coupons.createdAt,
    })
    .from(coupons)
    .innerJoin(rewards, eq(rewards.id, coupons.rewardId))
    .where(and(eq(coupons.clientId, clientId), sql`${coupons.redemptionId} is null`))
    .orderBy(sql`${coupons.createdAt} desc`, sql`${coupons.id} desc`);
  return filas;
}
