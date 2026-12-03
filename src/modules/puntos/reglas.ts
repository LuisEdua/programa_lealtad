/**
 * Motor de reglas de la sección 4. Funciones puras: no leen la base ni la hora
 * actual, así que se prueban con datos inventados y siempre dan el mismo resultado.
 *
 * Los montos se manejan en CENTAVOS (enteros) para no arrastrar errores de
 * punto flotante: 0.1 + 0.2 !== 0.3 en JavaScript, pero 10 + 20 === 30.
 */
import { FECHA_CORTE } from "./fechas";

export const NIVELES = ["Bronce", "Plata", "Oro"] as const;
export type Nivel = (typeof NIVELES)[number];

export const BONO_PEDIDO = 250;
export const DIAS_PARA_RIESGO = 90;
export const DIAS_CUMPLEANOS = 7;
// Umbrales del nivel, en centavos.
const PLATA_DESDE = 150_000_00;
const ORO_DESDE_MAS_DE = 400_000_00;

/** Tipos de movimiento que calcula este motor. `canje` y `devolucion` los crea el canje (fase 7). */
export const TIPOS_DE_LA_FUENTE = ["pago", "reembolso", "bono_orden_entregada"] as const;
export type TipoDeLaFuente = (typeof TIPOS_DE_LA_FUENTE)[number];

/** Pago tal como está en la base. */
export type PagoGuardado = {
  id: number;
  status: string;
  mxnCentavos: number | null; // null = moneda no soportada → el pago se ignora
  fecha: string; // local_date: paid_at (o created_at) en hora de México
};

/** Pedido tal como está en la base. */
export type PedidoGuardado = {
  id: number;
  status: string;
  paymentStatus: string;
  fecha: string; // local_date: created_at en hora de México
};

export type Movimiento = {
  tipo: TipoDeLaFuente;
  referencia: string; // "pago:3220" | "orden:3047"
  fecha: string;
  puntos: number;
};

export type LealtadCliente = {
  movimientos: Movimiento[];
  puntos: number; // ganados (sin restar canjes)
  gasto12mCentavos: number;
  nivel: Nivel;
  ultimaActividad: string | null;
  tienePagoExitoso: boolean;
};

/** Suma (o resta) días a una fecha "YYYY-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Días enteros de `desde` a `hasta` (ambas "YYYY-MM-DD"). */
export function diasEntre(desde: string, hasta: string): number {
  const ms = Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** 1 punto por cada $10 MXN, hacia abajo: floor(mxn / 10). $10 = 1,000 centavos. */
export function puntosPorMonto(mxnCentavos: number): number {
  return Math.floor(mxnCentavos / 1_000);
}

/** Bronce < $150,000 ≤ Plata ≤ $400,000 < Oro. */
export function nivelPorGasto(gastoCentavos: number): Nivel {
  if (gastoCentavos > ORO_DESDE_MAS_DE) return "Oro";
  if (gastoCentavos >= PLATA_DESDE) return "Plata";
  return "Bronce";
}

/**
 * Cuánto gasto (en centavos) le falta para subir de nivel. Oro no tiene siguiente.
 * Plata empieza en $150,000.00; Oro en "más de $400,000", o sea $400,000.01.
 */
export function faltaParaSiguienteNivel(gastoCentavos: number): { siguiente: Nivel | null; faltaCentavos: number } {
  if (gastoCentavos < PLATA_DESDE) return { siguiente: "Plata", faltaCentavos: PLATA_DESDE - gastoCentavos };
  if (gastoCentavos <= ORO_DESDE_MAS_DE) return { siguiente: "Oro", faltaCentavos: ORO_DESDE_MAS_DE + 1 - gastoCentavos };
  return { siguiente: null, faltaCentavos: 0 };
}

/** Riesgo: al menos un pago succeeded y 90 días o más sin actividad. */
export function evaluarRiesgo(
  ultimaActividad: string | null,
  tienePagoExitoso: boolean,
  corte = FECHA_CORTE,
): { enRiesgo: boolean; diasSinActividad: number | null } {
  if (ultimaActividad === null) return { enRiesgo: false, diasSinActividad: null };
  const dias = diasEntre(ultimaActividad, corte);
  return { enRiesgo: tienePagoExitoso && dias >= DIAS_PARA_RIESGO, diasSinActividad: dias };
}

/**
 * Si el cumpleaños de `dob` cae entre `desde` y `hasta` (ambas inclusive), devuelve
 * esa fecha ("2026-05-03"); si no, null.
 *
 * Recorre los días de la ventana (31 como mucho) y compara mes-día. Un dob del
 * 29 de febrero solo coincide si la ventana incluye un 29 de febrero real (año bisiesto).
 */
export function cumpleanosEnVentana(dob: string | null, desde: string, hasta: string): string | null {
  if (!dob) return null;
  const mesDia = dob.slice(5, 10); // "MM-DD"
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    if (dia.slice(5, 10) === mesDia) return dia;
  }
  return null;
}

/**
 * Cumpleaños próximo de la sección 4: entre el corte y el corte + 7 días.
 * Con el corte fijo (30 abr – 7 may) un 29 de febrero nunca entra.
 */
export function cumpleanosProximo(dob: string | null, corte = FECHA_CORTE): string | null {
  return cumpleanosEnVentana(dob, corte, sumarDias(corte, DIAS_CUMPLEANOS));
}

/**
 * La misma fecha un mes después. Si ese mes es más corto, se queda en su último día:
 * 31 de enero → 28 (o 29) de febrero.
 */
export function sumarUnMes(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number); // mes de 1 a 12
  // En Date.UTC los meses van de 0 a 11, así que `mes` ya es el mes siguiente.
  const ultimoDiaDelMesSiguiente = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes, Math.min(dia, ultimoDiaDelMesSiguiente))).toISOString().slice(0, 10);
}

/**
 * Calcula todo lo de un cliente a partir de sus pagos y pedidos guardados.
 * Ignora lo posterior al corte y los pagos en moneda no soportada.
 */
export function calcularLealtad(
  pagos: PagoGuardado[],
  pedidos: PedidoGuardado[],
  corte = FECHA_CORTE,
): LealtadCliente {
  const inicio12m = sumarDias(corte, -365); // el gasto cuenta con fecha MAYOR a esta
  const movimientos: Movimiento[] = [];
  let gasto12mCentavos = 0;
  let ultimaActividad: string | null = null;
  let tienePagoExitoso = false;

  const registrarActividad = (fecha: string) => {
    // Las fechas "YYYY-MM-DD" se comparan bien como texto.
    if (ultimaActividad === null || fecha > ultimaActividad) ultimaActividad = fecha;
  };

  for (const pago of pagos) {
    if (pago.fecha > corte || pago.mxnCentavos === null) continue;
    const puntos = puntosPorMonto(pago.mxnCentavos);
    const referencia = `pago:${pago.id}`;

    if (pago.status === "succeeded") {
      tienePagoExitoso = true;
      registrarActividad(pago.fecha);
      if (pago.fecha > inicio12m) gasto12mCentavos += pago.mxnCentavos;
      if (puntos > 0) movimientos.push({ tipo: "pago", referencia, fecha: pago.fecha, puntos });
    } else if (pago.status === "refunded" && puntos > 0) {
      // Gana sus puntos y los pierde el mismo día: neto 0, pero queda en el historial.
      movimientos.push({ tipo: "pago", referencia, fecha: pago.fecha, puntos });
      movimientos.push({ tipo: "reembolso", referencia, fecha: pago.fecha, puntos: -puntos });
    }
    // failed, disputed o cualquier otro estado: nada.
  }

  for (const pedido of pedidos) {
    if (pedido.fecha > corte) continue;
    if (pedido.status !== "cancelled") registrarActividad(pedido.fecha);
    if (pedido.status === "delivered" && pedido.paymentStatus === "paid") {
      movimientos.push({
        tipo: "bono_orden_entregada",
        referencia: `orden:${pedido.id}`,
        fecha: pedido.fecha,
        puntos: BONO_PEDIDO,
      });
    }
  }

  // Orden estable para el historial: por fecha y, en el mismo día, por referencia.
  movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.referencia.localeCompare(b.referencia));

  return {
    movimientos,
    puntos: movimientos.reduce((suma, m) => suma + m.puntos, 0),
    gasto12mCentavos,
    nivel: nivelPorGasto(gasto12mCentavos),
    ultimaActividad,
    tienePagoExitoso,
  };
}
