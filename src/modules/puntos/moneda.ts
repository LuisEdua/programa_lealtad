/**
 * Conversión a MXN (sección 4): monto × tipo de cambio, redondeado a centavos.
 * Un pago en una moneda que no esté en la tabla se ignora (devuelve null).
 */

// Tipos de cambio fijos en centésimas, para hacer la cuenta con enteros.
// (18.50 → 1850). Así evitamos errores de redondeo de los decimales.
const TIPOS_DE_CAMBIO_CENTESIMAS: Record<string, number> = {
  USD: 1850,
  EUR: 2000,
  GBP: 2350,
  CAD: 1350,
  AUD: 1200,
};

export const MONEDAS_SOPORTADAS = Object.keys(TIPOS_DE_CAMBIO_CENTESIMAS);

/**
 * Devuelve el monto en MXN con 2 decimales, o null si la moneda no se soporta.
 *
 * Cuenta en enteros: centavos del monto × tipo en centésimas = diezmilésimas de
 * peso; se divide entre 100 y se redondea al centavo más cercano.
 * Ejemplo: 10.05 USD → 1005 × 1850 = 1,859,250 → /100 = 18,592.5 → 18,593 centavos = 185.93 MXN.
 */
export function convertirAMxn(monto: number, moneda: string): number | null {
  const tipo = TIPOS_DE_CAMBIO_CENTESIMAS[moneda.trim().toUpperCase()];
  if (tipo === undefined || !Number.isFinite(monto)) return null;
  const centavos = Math.round(monto * 100); // 10.05 → 1005 (corrige el 10.049999... del float)
  const centavosMxn = Math.round((centavos * tipo) / 100);
  return centavosMxn / 100;
}
