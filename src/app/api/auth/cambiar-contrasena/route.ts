import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { internalUsers } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { obtenerIp } from "@/lib/ip";
import {
  hashContrasena,
  validarNuevaContrasena,
  verificarContrasena,
} from "@/modules/auth/contrasenas";
import { revocarSesionesDeCuenta } from "@/modules/auth/sesiones";
import { conPermiso } from "@/modules/permisos/guardas";

const esquema = z.object({
  actual: z.string().min(1).max(200),
  nueva: z.string().min(1).max(200),
});

// POST /api/auth/cambiar-contrasena  { actual, nueva }
// Basta con tener sesión (aunque tenga el cambio pendiente: para eso existe).
export const POST = conPermiso(
  null,
  async (req, _ctx, usuario) => {
    const datos = esquema.safeParse(await req.json().catch(() => null));
    if (!datos.success) {
      return Response.json({ error: "Faltan datos" }, { status: 400 });
    }
    const { actual, nueva } = datos.data;

    const db = getDb();
    const [fila] = await db
      .select({ passwordHash: internalUsers.passwordHash })
      .from(internalUsers)
      .where(eq(internalUsers.id, usuario.id));

    if (!fila || !(await verificarContrasena(actual, fila.passwordHash))) {
      return Response.json({ error: "La contraseña actual no es correcta" }, { status: 400 });
    }
    if (nueva === actual) {
      return Response.json({ error: "La nueva contraseña debe ser distinta" }, { status: 400 });
    }
    const problema = validarNuevaContrasena(nueva, { email: usuario.email, nombre: usuario.name });
    if (problema) {
      return Response.json({ error: problema }, { status: 400 });
    }

    await db
      .update(internalUsers)
      .set({ passwordHash: await hashContrasena(nueva), mustChangePassword: false })
      .where(eq(internalUsers.id, usuario.id));

    // Las demás sesiones abiertas (otros dispositivos) dejan de servir.
    await revocarSesionesDeCuenta("internal", usuario.id, usuario.sessionId);
    await registrarAuditoria({
      actorType: "internal",
      actorId: usuario.id,
      action: "cambiar_contrasena",
      target: `internal_user:${usuario.id}`,
      ip: obtenerIp(req.headers),
    });

    return Response.json({ ok: true });
  },
  { permitirCambioPendiente: true },
);
