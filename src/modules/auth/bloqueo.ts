/**
 * Bloqueo temporal tras varios intentos fallidos (punto extra del PDF).
 *
 * Regla: 5 fallos seguidos (sin un acceso exitoso en medio) dentro de 15 minutos
 * bloquean ese correo por 15 minutos. Aplica igual al panel y al portal.
 *
 * Todo queda en la tabla `login_attempts`: cada intento es una fila, y el
 * intento que provoca el bloqueo guarda `blocked_until`.
 */
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { loginAttempts } from "@/db/schema";
import type { TipoCuenta } from "./sesiones";

export const MAX_FALLOS = 5;
export const VENTANA_MS = 15 * 60 * 1000;
export const DURACION_BLOQUEO_MS = 15 * 60 * 1000;

type Intento = { succeeded: boolean; createdAt: Date };

/**
 * Función pura: recibe los intentos recientes (del más nuevo al más viejo) y
 * cuenta los fallos seguidos dentro de la ventana, hasta el primer éxito.
 */
export function contarFallosSeguidos(intentos: Intento[], ahora: Date): number {
  let fallos = 0;
  for (const intento of intentos) {
    if (ahora.getTime() - intento.createdAt.getTime() > VENTANA_MS) break; // fuera de la ventana
    if (intento.succeeded) break; // un éxito reinicia la cuenta
    fallos++;
  }
  return fallos;
}

/** Función pura: ¿hasta cuándo bloquear? null si todavía no toca. */
export function calcularBloqueo(intentos: Intento[], ahora: Date): Date | null {
  return contarFallosSeguidos(intentos, ahora) >= MAX_FALLOS
    ? new Date(ahora.getTime() + DURACION_BLOQUEO_MS)
    : null;
}

/** Si el correo está bloqueado ahora, devuelve hasta cuándo; si no, null. */
export async function bloqueadoHasta(tipo: TipoCuenta, email: string): Promise<Date | null> {
  const [fila] = await getDb()
    .select({ blockedUntil: loginAttempts.blockedUntil })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.accountType, tipo),
        eq(loginAttempts.email, email),
        gt(loginAttempts.blockedUntil, new Date()),
      ),
    )
    .orderBy(desc(loginAttempts.blockedUntil))
    .limit(1);
  return fila?.blockedUntil ?? null;
}

/**
 * Registra un intento. Si fue fallido y completa los 5 fallos seguidos,
 * guarda el bloqueo y devuelve hasta cuándo dura.
 */
export async function registrarIntento(
  tipo: TipoCuenta,
  email: string,
  exito: boolean,
  ip: string | null,
): Promise<Date | null> {
  const db = getDb();
  const ahora = new Date();

  let bloqueo: Date | null = null;
  if (!exito) {
    const recientes = await db
      .select({ succeeded: loginAttempts.succeeded, createdAt: loginAttempts.createdAt })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.accountType, tipo),
          eq(loginAttempts.email, email),
          gt(loginAttempts.createdAt, new Date(ahora.getTime() - VENTANA_MS)),
        ),
      )
      .orderBy(desc(loginAttempts.createdAt))
      .limit(MAX_FALLOS);
    // Sumamos el intento actual (todavía no está en la tabla) al principio de la lista.
    bloqueo = calcularBloqueo([{ succeeded: false, createdAt: ahora }, ...recientes], ahora);
  }

  await db.insert(loginAttempts).values({
    accountType: tipo,
    email,
    succeeded: exito,
    ip,
    blockedUntil: bloqueo,
    createdAt: ahora,
  });
  return bloqueo;
}
