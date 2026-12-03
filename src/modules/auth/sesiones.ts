/**
 * Sesiones propias con cookie httpOnly.
 *
 * - Al iniciar sesión se genera un token aleatorio. El token viaja SOLO en la
 *   cookie; en la tabla `sessions` se guarda su SHA-256 como `id`.
 * - Si alguien roba la base, no puede usar las sesiones: tendría hashes, no tokens.
 * - La cookie es httpOnly (JavaScript del navegador no la puede leer),
 *   secure en producción (solo HTTPS) y sameSite=lax (el navegador no la manda
 *   en peticiones POST que vienen de otros sitios).
 */
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { sessions } from "@/db/schema";
import { generarToken, hashToken } from "./tokens";

export type TipoCuenta = "internal" | "portal";

// Cookies distintas: una sesión del panel nunca sirve para el portal ni al revés.
export const NOMBRE_COOKIE: Record<TipoCuenta, string> = {
  internal: "sesion_panel",
  portal: "sesion_portal",
};

// Expiración absoluta: pasado este tiempo hay que volver a iniciar sesión.
export const DURACION_SESION_MS = 8 * 60 * 60 * 1000; // 8 horas

export async function crearSesion(tipo: TipoCuenta, accountId: number): Promise<void> {
  const token = generarToken();
  const expiresAt = new Date(Date.now() + DURACION_SESION_MS);

  await getDb().insert(sessions).values({
    id: hashToken(token),
    accountType: tipo,
    accountId,
    expiresAt,
  });

  (await cookies()).set(NOMBRE_COOKIE[tipo], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** Devuelve la sesión vigente de la cookie, o null si no hay, expiró o fue revocada. */
export async function leerSesion(
  tipo: TipoCuenta,
): Promise<{ id: string; accountId: number } | null> {
  const token = (await cookies()).get(NOMBRE_COOKIE[tipo])?.value;
  if (!token) return null;

  const [sesion] = await getDb()
    .select({ id: sessions.id, accountId: sessions.accountId })
    .from(sessions)
    .where(
      and(
        eq(sessions.id, hashToken(token)),
        eq(sessions.accountType, tipo),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return sesion ?? null;
}

/** Cierra la sesión actual: la revoca en la base y borra la cookie. */
export async function cerrarSesion(tipo: TipoCuenta): Promise<void> {
  const almacen = await cookies();
  const token = almacen.get(NOMBRE_COOKIE[tipo])?.value;
  if (token) {
    await getDb()
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.id, hashToken(token)), isNull(sessions.revokedAt)));
  }
  almacen.delete(NOMBRE_COOKIE[tipo]);
}

/**
 * Revoca todas las sesiones abiertas de una cuenta (al desactivar un usuario,
 * cambiar o restablecer su contraseña). `exceptoId` deja viva la sesión actual.
 */
export async function revocarSesionesDeCuenta(
  tipo: TipoCuenta,
  accountId: number,
  exceptoId?: string,
): Promise<void> {
  const condiciones = [
    eq(sessions.accountType, tipo),
    eq(sessions.accountId, accountId),
    isNull(sessions.revokedAt),
  ];
  if (exceptoId) condiciones.push(ne(sessions.id, exceptoId));

  await getDb()
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(...condiciones));
}
