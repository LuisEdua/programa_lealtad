/**
 * Acceso al portal generado desde el panel (sección 5).
 *
 * "Generar acceso" y "Restablecer acceso" son la misma operación: una contraseña
 * temporal aleatoria nueva, que se muestra una sola vez. Solo se guarda su hash, el
 * cliente debe cambiarla al entrar, y las sesiones abiertas con la anterior se cierran.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, portalAccounts } from "@/db/schema";
import { ErrorDeNegocio } from "@/lib/http";
import { generarContrasenaTemporal, hashContrasena } from "@/modules/auth/contrasenas";
import { revocarSesionesDeCuenta } from "@/modules/auth/sesiones";

export async function generarAccesoPortal(clientId: number): Promise<{
  contrasenaTemporal: string;
  eraNuevo: boolean;
  cliente: { email: string; name: string };
}> {
  const db = getDb();
  const [cuenta] = await db
    .select({ id: portalAccounts.id, status: portalAccounts.status, email: clients.email, name: clients.name })
    .from(portalAccounts)
    .innerJoin(clients, eq(clients.id, portalAccounts.clientId))
    .where(eq(portalAccounts.clientId, clientId));
  if (!cuenta) throw new ErrorDeNegocio("Cliente no encontrado", 404);

  const contrasenaTemporal = generarContrasenaTemporal();
  await db
    .update(portalAccounts)
    .set({
      status: "active",
      passwordHash: await hashContrasena(contrasenaTemporal),
      mustChangePassword: true,
      passwordGeneratedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(portalAccounts.id, cuenta.id));

  // La contraseña anterior deja de servir, y también las sesiones abiertas con ella.
  await revocarSesionesDeCuenta("portal", cuenta.id);
  return {
    contrasenaTemporal,
    eraNuevo: cuenta.status === "no_access",
    cliente: { email: cuenta.email, name: cuenta.name },
  };
}

/** Estado del acceso para la ficha del panel (nunca el hash). */
export async function estadoAccesoPortal(clientId: number) {
  const [cuenta] = await getDb()
    .select({
      status: portalAccounts.status,
      mustChangePassword: portalAccounts.mustChangePassword,
      passwordGeneratedAt: portalAccounts.passwordGeneratedAt,
    })
    .from(portalAccounts)
    .where(eq(portalAccounts.clientId, clientId));
  return cuenta ?? null;
}
