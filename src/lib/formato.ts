/**
 * Formatos para mostrar datos en pantalla (es-MX).
 */
const PESOS = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const ENTERO = new Intl.NumberFormat("es-MX");

/** "184220.35" o 184220.35 → "$184,220.35" */
export function pesos(valor: string | number | null): string {
  return valor === null ? "—" : PESOS.format(Number(valor));
}

const FECHA_LARGA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-12-02" → "2 de diciembre de 2026" (fecha de calendario: se lee en UTC para no moverla de día). */
export function fechaLarga(fecha: string): string {
  return FECHA_LARGA.format(new Date(`${fecha}T00:00:00Z`));
}

/** 13490 → "13,490" */
export function entero(valor: number): string {
  return ENTERO.format(valor);
}

/** Etiquetas de los tipos de movimiento. */
export const TIPO_MOVIMIENTO: Record<string, string> = {
  pago: "Pago",
  reembolso: "Reembolso",
  bono_orden_entregada: "Bono por pedido entregado",
  canje: "Canje",
  devolucion: "Devolución de canje",
};

/** "15% de descuento · compra mínima $500.00 · válido 30 días" */
export function describirDescuento(r: {
  discountType: string | null;
  discountValue: string | null;
  minPurchase: string | null;
  validityDays: number | null;
}): string {
  if (!r.discountType || !r.discountValue) return "";
  const valor = r.discountType === "percentage" ? `${Number(r.discountValue)}%` : pesos(r.discountValue);
  const partes = [`${valor} de descuento`];
  if (r.minPurchase !== null && Number(r.minPurchase) > 0) partes.push(`compra mínima ${pesos(r.minPurchase)}`);
  if (r.validityDays) partes.push(`válido ${r.validityDays} día${r.validityDays === 1 ? "" : "s"}`);
  return partes.join(" · ");
}

export const ESTADO_CANJE: Record<string, string> = {
  pending: "Pendiente de entrega",
  delivered: "Entregado",
  cancelled: "Cancelado",
  coupon_issued: "Cupón emitido",
};

export const ESTADO_CUPON: Record<string, string> = {
  active: "Vigente",
  used: "Usado",
  expired: "Vencido",
  cancelled: "Cancelado",
};

/** De qué lista salió un cupón de regalo. */
export const ORIGEN_CUPON: Record<string, string> = {
  canje: "Canje",
  riesgo: "Te extrañamos",
  cumpleanos: "Cumpleaños",
};
