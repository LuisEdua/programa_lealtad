/**
 * Inicio de sesión de clientes en el portal. Mismo esquema que el panel:
 * bloqueo por intentos (login_attempts con account_type 'portal'), hash de relleno
 * para no revelar qué correos existen y un solo mensaje de error.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, portalAccounts } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { bloqueadoHasta, registrarIntento } from "@/modules/auth/bloqueo";
import { obtenerHashDeRelleno, verificarContrasena } from "@/modules/auth/contrasenas";
import type { ResultadoLogin } from "@/modules/auth/login-interno";
import { crearSesion } from "@/modules/auth/sesiones";

export async function iniciarSesionPortal(email: string, password: string, ip: string | null): Promise<ResultadoLogin> {
  const hasta = await bloqueadoHasta("portal", email);
  if (hasta) return { ok: false, motivo: "bloqueado", hasta };

  // Solo cuentas con acceso generado. Si el correo apareciera en más de un cliente
  // (la fuente no lo garantiza), no se deja entrar a ninguno: no sabríamos de quién es.
  const cuentas = await getDb()
    .select({
      id: portalAccounts.id,
      clientId: portalAccounts.clientId,
      passwordHash: portalAccounts.passwordHash,
      mustChangePassword: portalAccounts.mustChangePassword,
    })
    .from(portalAccounts)
    .innerJoin(clients, eq(clients.id, portalAccounts.clientId))
    .where(and(eq(clients.email, email), eq(portalAccounts.status, "active")))
    .limit(2);
  const cuenta = cuentas.length === 1 ? cuentas[0] : undefined;

  const coincide = await verificarContrasena(password, cuenta?.passwordHash ?? obtenerHashDeRelleno());
  const exito = Boolean(cuenta && coincide);

  const bloqueo = await registrarIntento("portal", email, exito, ip);
  if (!exito || !cuenta) {
    return bloqueo ? { ok: false, motivo: "bloqueado", hasta: bloqueo } : { ok: false, motivo: "credenciales" };
  }

  await crearSesion("portal", cuenta.id);
  await registrarAuditoria({ actorType: "portal", actorId: cuenta.clientId, action: "login", ip });
  return { ok: true, debeCambiar: cuenta.mustChangePassword };
}
