/**
 * Cupones de regalo: el equipo interno envía un cupón de descuento a los clientes de una
 * lista (en riesgo o de cumpleaños): a todos o solo a los que seleccione. No cuestan puntos
 * ni crean un canje.
 *
 * - El descuento sale de una recompensa de tipo "discount" del catálogo (su valor, compra
 *   mínima y vigencia). No descuenta su stock: el stock es para los canjes con puntos.
 * - La lista la arma el servidor (listarEnRiesgo / listarCumpleanos). Si el navegador manda
 *   clientes seleccionados, solo se usan los que SÍ están en esa lista.
 * - Excluyente: quien recibió un cupón de regalo en el último mes (de cualquier lista) no
 *   recibe otro. La pantalla lo marca y no deja seleccionarlo; aquí se vuelve a revisar.
 * - Opcional: se avisa por correo (Brevo) con el código.
 * - Cada cupón se imprime en el log del servidor (en Vercel: Logs): id del cliente, código,
 *   vencimiento y si salió el correo. El correo del cliente no va al log.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { coupons, rewards } from "@/db/schema";
import { describirDescuento } from "@/lib/formato";
import { ErrorDeNegocio } from "@/lib/http";
import { enviarCorreo } from "@/modules/correo/brevo";
import { correoCuponRegalo } from "@/modules/correo/plantillas";
import { urlDeLaApp } from "@/modules/correo/url-app";
import { fechaLocalMexico, hoyEnMexico } from "@/modules/puntos/fechas";
import { generarCodigoCupon, venceEl } from "./reglas-canje";

export const ORIGENES_REGALO = ["riesgo", "cumpleanos"] as const;
export type OrigenRegalo = (typeof ORIGENES_REGALO)[number];

/** "Último mes" en SQL: un cupón de regalo creado después de esto excluye al cliente. */
const HACE_UN_MES = sql`now() - interval '1 month'`;

/** Correos en paralelo: pocos a la vez para no saturar a Brevo. */
const CORREOS_A_LA_VEZ = 5;

export type CuponNuevo = { clientId: number; codigo: string; venceEl: string };

export type Plan = {
  nuevos: CuponNuevo[];
  yaRecibieron: number; // tenían un regalo del último mes
  fueraDeLista: number; // seleccionados que no están en la lista (se ignoran)
};

/**
 * Regla pura: a quién se le crea cupón.
 * - `seleccion` null = todos los de la lista; si no, solo los seleccionados QUE estén en la lista.
 * - Se omiten repetidos y a quien ya recibió un regalo en el último mes.
 */
export function planearRegalos(datos: {
  lista: number[];
  seleccion: number[] | null;
  yaRecibieron: Set<number>;
  hoy: string;
  diasVigencia: number;
  generarCodigo?: () => string;
}): Plan {
  const generar = datos.generarCodigo ?? generarCodigoCupon;
  const enLista = new Set(datos.lista);
  const pedidos = [...new Set(datos.seleccion ?? datos.lista)];
  const validos = pedidos.filter((id) => enLista.has(id));
  const destinatarios = validos.filter((id) => !datos.yaRecibieron.has(id));
  const vence = venceEl(datos.hoy, datos.diasVigencia);
  return {
    nuevos: destinatarios.map((clientId) => ({ clientId, codigo: generar(), venceEl: vence })),
    yaRecibieron: validos.length - destinatarios.length,
    fueraDeLista: pedidos.length - validos.length,
  };
}

/**
 * Clientes (de `clientIds`) que recibieron un cupón de regalo en el último mes, con la
 * fecha del más reciente (hora de México). Para marcar la lista y para excluirlos.
 */
export async function regalosDelUltimoMes(clientIds: number[]): Promise<Map<number, string>> {
  if (clientIds.length === 0) return new Map();
  const filas = await getDb()
    .select({ clientId: coupons.clientId, ultimo: sql<Date>`max(${coupons.createdAt})`.mapWith((v) => new Date(v)) })
    .from(coupons)
    .where(
      and(
        isNull(coupons.redemptionId), // solo los de regalo
        inArray(coupons.clientId, clientIds),
        sql`${coupons.createdAt} >= ${HACE_UN_MES}`,
      ),
    )
    .groupBy(coupons.clientId);
  return new Map(filas.map((f) => [f.clientId, fechaLocalMexico(f.ultimo)]));
}

export type ClienteDeLista = { id: number; name: string; email: string };

export type ResultadoRegalos = {
  recompensa: string;
  enviados: number; // cupones creados ahora
  yaRecibieron: number; // omitidos por tener uno del último mes
  fueraDeLista: number; // seleccionados que no estaban en la lista
  venceEl: string | null;
  correos: { enviados: number; fallidos: number } | null; // null = no se pidió correo
};

/** Crea los cupones de regalo y, si se pide, avisa por correo. */
export async function enviarCuponesDeRegalo(datos: {
  origen: OrigenRegalo;
  rewardId: number;
  lista: ClienteDeLista[]; // la lista calculada por el servidor
  seleccion: number[] | null; // null = todos
  enviarCorreo: boolean;
}): Promise<ResultadoRegalos> {
  const hoy = hoyEnMexico();
  const ids = datos.lista.map((c) => c.id);

  const { recompensa, plan } = await getDb().transaction(async (tx) => {
    // Un solo envío a la vez (de cualquier lista): si alguien oprime el botón dos veces, el
    // segundo espera aquí y luego ve los cupones del primero, y los omite.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cupones_de_regalo'))`);

    const [recompensa] = await tx.select().from(rewards).where(eq(rewards.id, datos.rewardId));
    if (!recompensa) throw new ErrorDeNegocio("Recompensa no encontrada", 404);
    if (recompensa.type !== "discount") throw new ErrorDeNegocio("Elige una recompensa de tipo descuento.", 400);
    if (!recompensa.isActive) throw new ErrorDeNegocio("Esa recompensa está inactiva.", 409);

    // Dentro de la transacción (después del candado) para ver lo que otro envío acaba de guardar.
    const recibieron =
      ids.length === 0
        ? []
        : await tx
            .selectDistinct({ clientId: coupons.clientId })
            .from(coupons)
            .where(
              and(
                isNull(coupons.redemptionId),
                inArray(coupons.clientId, ids),
                sql`${coupons.createdAt} >= ${HACE_UN_MES}`,
              ),
            );

    const plan = planearRegalos({
      lista: ids,
      seleccion: datos.seleccion,
      yaRecibieron: new Set(recibieron.map((r) => r.clientId)),
      hoy,
      diasVigencia: recompensa.validityDays ?? 1,
    });

    // Una sola inserción (la lista más grande, riesgo, son ~300 filas). Si un código chocara
    // con uno existente, el UNIQUE hace fallar toda la transacción: no queda nada a medias.
    if (plan.nuevos.length > 0) {
      await tx.insert(coupons).values(
        plan.nuevos.map((c) => ({
          clientId: c.clientId,
          rewardId: recompensa.id,
          origin: datos.origen,
          code: c.codigo,
          expiresAt: c.venceEl,
        })),
      );
    }
    return { recompensa, plan };
  });

  // Ya guardados: ahora los correos (si se pidieron) y el log. Un correo que falla no
  // deshace el cupón: el cliente lo ve igual en su portal.
  const porId = new Map(datos.lista.map((c) => [c.id, c]));
  const descuento = describirDescuento({ ...recompensa, validityDays: null });
  const resultadoCorreo = new Map<number, string>();
  let correosEnviados = 0;

  if (datos.enviarCorreo) {
    for (let i = 0; i < plan.nuevos.length; i += CORREOS_A_LA_VEZ) {
      const grupo = plan.nuevos.slice(i, i + CORREOS_A_LA_VEZ);
      await Promise.all(
        grupo.map(async (c) => {
          const cliente = porId.get(c.clientId)!;
          const envio = await enviarCorreo(
            correoCuponRegalo({
              nombre: cliente.name,
              email: cliente.email,
              origen: datos.origen,
              recompensa: recompensa.name,
              descuento,
              codigo: c.codigo,
              venceEl: c.venceEl,
              urlPortal: `${urlDeLaApp()}/portal/login`,
            }),
          );
          if (envio.enviado) correosEnviados++;
          resultadoCorreo.set(c.clientId, envio.enviado ? "enviado" : `no enviado (${envio.motivo})`);
        }),
      );
    }
  }

  for (const c of plan.nuevos) {
    const correo = datos.enviarCorreo ? `, correo ${resultadoCorreo.get(c.clientId)}` : "";
    console.log(`Cupón de regalo (${datos.origen}): cliente #${c.clientId} → ${c.codigo}, vence ${c.venceEl}${correo}`);
  }
  console.log(
    `Cupones de regalo (${datos.origen}) con "${recompensa.name}": ${plan.nuevos.length} enviados, ` +
      `${plan.yaRecibieron} ya tenían uno del último mes` +
      (datos.enviarCorreo ? `, ${correosEnviados} correos enviados.` : "."),
  );

  return {
    recompensa: recompensa.name,
    enviados: plan.nuevos.length,
    yaRecibieron: plan.yaRecibieron,
    fueraDeLista: plan.fueraDeLista,
    venceEl: plan.nuevos[0]?.venceEl ?? null,
    correos: datos.enviarCorreo ? { enviados: correosEnviados, fallidos: plan.nuevos.length - correosEnviados } : null,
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
  return getDb()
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
    .where(and(eq(coupons.clientId, clientId), isNull(coupons.redemptionId)))
    .orderBy(sql`${coupons.createdAt} desc`, sql`${coupons.id} desc`);
}
