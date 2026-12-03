/**
 * Cliente de la sesión del portal. Es la ÚNICA fuente del clientId en el portal:
 * ninguna página ni ruta del portal acepta un id de cliente en la URL o en el cuerpo.
 */
import { and, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { clients, portalAccounts } from "@/db/schema";
import { leerSesion } from "@/modules/auth/sesiones";

export type ClienteActual = {
  accountId: number;
  clientId: number;
  name: string;
  email: string;
  dob: string | null;
  mustChangePassword: boolean;
  sessionId: string;
};

export const obtenerClienteActual = cache(async (): Promise<ClienteActual | null> => {
  const sesion = await leerSesion("portal");
  if (!sesion) return null;

  const [cliente] = await getDb()
    .select({
      accountId: portalAccounts.id,
      clientId: portalAccounts.clientId,
      name: clients.name,
      email: clients.email,
      dob: clients.dob,
      mustChangePassword: portalAccounts.mustChangePassword,
    })
    .from(portalAccounts)
    .innerJoin(clients, eq(clients.id, portalAccounts.clientId))
    // Si se le quitara el acceso, su sesión deja de servir.
    .where(and(eq(portalAccounts.id, sesion.accountId), eq(portalAccounts.status, "active")))
    .limit(1);

  return cliente ? { ...cliente, sessionId: sesion.id } : null;
});
