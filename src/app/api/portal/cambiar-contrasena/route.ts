import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { portalAccounts } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { hashContrasena, validarNuevaContrasena, verificarContrasena } from "@/modules/auth/contrasenas";
import { revocarSesionesDeCuenta } from "@/modules/auth/sesiones";
import { conCliente } from "@/modules/portal/guardas";

const esquema = z.object({ actual: z.string().min(1).max(200), nueva: z.string().min(1).max(200) });

// POST /api/portal/cambiar-contrasena  { actual, nueva }
// Obligatorio en el primer ingreso. La nueva no puede contener correo, nombre ni fecha de nacimiento.
export const POST = conCliente(
  async (req, _ctx, cliente) => {
    const { actual, nueva } = await leerCuerpo(req, esquema);
    const db = getDb();
    const [cuenta] = await db
      .select({ passwordHash: portalAccounts.passwordHash })
      .from(portalAccounts)
      .where(eq(portalAccounts.id, cliente.accountId));

    if (!cuenta?.passwordHash || !(await verificarContrasena(actual, cuenta.passwordHash))) {
      return Response.json({ error: "La contraseña actual no es correcta" }, { status: 400 });
    }
    if (nueva === actual) return Response.json({ error: "La nueva contraseña debe ser distinta" }, { status: 400 });
    const problema = validarNuevaContrasena(nueva, { email: cliente.email, nombre: cliente.name, dob: cliente.dob });
    if (problema) return Response.json({ error: problema }, { status: 400 });

    await db
      .update(portalAccounts)
      .set({ passwordHash: await hashContrasena(nueva), mustChangePassword: false, updatedAt: new Date() })
      .where(eq(portalAccounts.id, cliente.accountId));
    await revocarSesionesDeCuenta("portal", cliente.accountId, cliente.sessionId);
    await registrarAuditoria({
      actorType: "portal",
      actorId: cliente.clientId,
      action: "cambiar_contrasena",
      ip: obtenerIp(req.headers),
    });
    return Response.json({ ok: true });
  },
  { permitirCambioPendiente: true },
);
