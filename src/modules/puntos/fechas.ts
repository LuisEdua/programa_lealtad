/**
 * Fechas de la sección 4.
 *
 * La API manda fechas en UTC. Las reglas usan la fecha LOCAL de México con
 * UTC−6 fijo (sin horario de verano). Trabajamos con fechas como texto
 * "YYYY-MM-DD" para no depender de la zona horaria del servidor.
 */

export const FECHA_CORTE = "2026-04-30";
const DESFASE_MEXICO_MS = -6 * 60 * 60 * 1000; // UTC−6

// "2026-05-01T05:28:14+00:00", "2026-05-01T05:28:14.123Z", "2026-05-01T05:28:14"
const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Convierte el texto de la API en Date. Si no trae zona horaria se asume UTC
 * (así lo documenta la fuente). Devuelve null si no es una fecha válida.
 */
export function parsearFechaUtc(texto: unknown): Date | null {
  if (typeof texto !== "string") return null;
  const limpio = texto.trim();
  if (!FORMATO_ISO.test(limpio)) return null;
  const conZona = /(Z|[+-]\d{2}:?\d{2})$/.test(limpio) ? limpio : `${limpio}Z`;
  const fecha = new Date(conZona);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/** Fecha local de México (UTC−6 fijo) como "YYYY-MM-DD". */
export function fechaLocalMexico(fecha: Date): string {
  // Restamos 6 horas y leemos la fecha "en UTC": es la fecha que marca un reloj en UTC−6.
  return new Date(fecha.getTime() + DESFASE_MEXICO_MS).toISOString().slice(0, 10);
}

/**
 * `dob` como fecha de calendario: los primeros 10 caracteres, sin convertir zona.
 * Devuelve null si no tiene forma de fecha válida.
 */
export function fechaDeCalendario(texto: unknown): string | null {
  if (typeof texto !== "string") return null;
  const fecha = texto.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  // Rechaza fechas imposibles como 2026-02-30 (Date las "corregiría" a marzo).
  const prueba = new Date(`${fecha}T00:00:00Z`);
  return !Number.isNaN(prueba.getTime()) && prueba.toISOString().slice(0, 10) === fecha ? fecha : null;
}

/**
 * Hoy en México ("YYYY-MM-DD"). Solo para canjes y cupones, que pasan en el presente;
 * las reglas de puntos de la sección 4 usan siempre FECHA_CORTE.
 */
export function hoyEnMexico(ahora: Date = new Date()): string {
  return fechaLocalMexico(ahora);
}
