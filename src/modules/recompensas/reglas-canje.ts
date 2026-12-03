/**
 * Reglas del canje (sección 5) como funciones puras: no leen la base ni la hora.
 * `canje.ts` las usa dentro de la transacción, con los datos ya bloqueados.
 */
import { randomInt } from "node:crypto";
import { sumarDias, type Nivel } from "@/modules/puntos/reglas";

const ORDEN_NIVEL: Record<Nivel, number> = { Bronce: 0, Plata: 1, Oro: 2 };

export type RecompensaParaCanje = {
  isActive: boolean;
  stock: number | null; // null = ilimitado
  minLevel: Nivel;
  perClientLimit: number | null; // null = sin límite
  pointsRequired: number;
};

/**
 * Devuelve el motivo (para mostrarle al cliente) por el que NO procede el canje,
 * o null si procede. Se revisa en el orden del PDF.
 */
export function motivoParaNoCanjear(datos: {
  recompensa: RecompensaParaCanje;
  nivelCliente: Nivel;
  puntosDisponibles: number;
  canjesPrevios: number; // canjes de esta recompensa por este cliente, sin contar cancelados
}): string | null {
  const { recompensa: r, nivelCliente, puntosDisponibles, canjesPrevios } = datos;
  if (!r.isActive) return "Esta recompensa ya no está disponible.";
  if (r.stock !== null && r.stock <= 0) return "Esta recompensa está agotada.";
  if (ORDEN_NIVEL[nivelCliente] < ORDEN_NIVEL[r.minLevel]) {
    return `Necesitas nivel ${r.minLevel} o superior; tu nivel es ${nivelCliente}.`;
  }
  if (r.perClientLimit !== null && canjesPrevios >= r.perClientLimit) {
    return `Ya alcanzaste el límite de ${r.perClientLimit} canje${r.perClientLimit === 1 ? "" : "s"} de esta recompensa.`;
  }
  if (puntosDisponibles < r.pointsRequired) {
    return `Te faltan ${r.pointsRequired - puntosDisponibles} puntos para esta recompensa.`;
  }
  return null;
}

// Sin 0/O ni 1/I/L: se dictan y se leen sin confundirse.
const ALFABETO_CUPON = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Código único de cupón con el formato del PDF: LEAL-7Q4K-92XM. Aleatorio criptográfico. */
export function generarCodigoCupon(): string {
  const bloque = () => Array.from({ length: 4 }, () => ALFABETO_CUPON[randomInt(ALFABETO_CUPON.length)]).join("");
  return `LEAL-${bloque()}-${bloque()}`;
}

/** Fecha de vencimiento: hoy + vigencia en días. El cupón vale hasta ese día inclusive. */
export function venceEl(hoy: string, diasVigencia: number): string {
  return sumarDias(hoy, diasVigencia);
}

export type EstadoCupon = "active" | "used" | "expired" | "cancelled";

/**
 * Estado real de un cupón hoy. Un cupón "active" cuya fecha ya pasó está vencido,
 * aunque el cron todavía no lo haya marcado en la base.
 */
export function estadoCupon(status: string, expiresAt: string, hoy: string): EstadoCupon {
  if (status === "active" && expiresAt < hoy) return "expired";
  return status as EstadoCupon;
}

/**
 * ¿Se puede cancelar un canje? Devuelve el motivo si NO, o null si sí.
 * - Producto: solo si sigue pendiente de entrega.
 * - Descuento: solo si el cupón sigue vigente (un cupón vencido no devuelve puntos).
 */
export function motivoParaNoCancelar(status: string, cupon: EstadoCupon | null): string | null {
  if (status === "cancelled") return "El canje ya está cancelado.";
  if (status === "delivered") return "El producto ya se entregó.";
  if (status === "coupon_issued") {
    if (cupon === "used") return "El cupón ya se usó.";
    if (cupon === "expired") return "El cupón ya venció; un cupón vencido no devuelve puntos.";
    if (cupon !== "active") return "El cupón no está vigente.";
  }
  return null;
}
