/**
 * Inicio de sesión del equipo interno (correo + contraseña).
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { internalUsers } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { bloqueadoHasta, registrarIntento } from "./bloqueo";
import { obtenerHashDeRelleno, verificarContrasena } from "./contrasenas";
import { crearSesion } from "./sesiones";

export const esquemaLogin = z.object({
  // El correo se guarda y compara siempre en minúsculas y sin espacios.
  email: z.string().trim().toLowerCase().pipe(z.email("Correo inválido").max(255)),
  password: z.string().min(1, "Escribe tu contraseña").max(200),
});

export type ResultadoLogin =
  | { ok: true; debeCambiar: boolean }
  | { ok: false; motivo: "credenciales" }
  | { ok: false; motivo: "bloqueado"; hasta: Date };

export async function iniciarSesionInterna(
  email: string,
  password: string,
  ip: string | null,
): Promise<ResultadoLogin> {
  // 1. ¿Está bloqueado por intentos fallidos? Entonces ni siquiera revisamos la contraseña.
  const hasta = await bloqueadoHasta("internal", email);
  if (hasta) return { ok: false, motivo: "bloqueado", hasta };

  // 2. Buscar al usuario y comparar la contraseña. Si no existe, comparamos contra
  //    un hash de relleno para tardar lo mismo (no revelar qué correos existen).
  const [usuario] = await getDb()
    .select({
      id: internalUsers.id,
      passwordHash: internalUsers.passwordHash,
      isActive: internalUsers.isActive,
      mustChangePassword: internalUsers.mustChangePassword,
    })
    .from(internalUsers)
    .where(eq(internalUsers.email, email))
    .limit(1);

  const coincide = await verificarContrasena(password, usuario?.passwordHash ?? obtenerHashDeRelleno());
  const exito = Boolean(usuario && usuario.isActive && coincide);

  // 3. Registrar el intento (y bloquear si van 5 fallos seguidos).
  const bloqueo = await registrarIntento("internal", email, exito, ip);
  if (!exito || !usuario) {
    // Mismo mensaje para "no existe", "contraseña incorrecta" y "desactivado".
    return bloqueo ? { ok: false, motivo: "bloqueado", hasta: bloqueo } : { ok: false, motivo: "credenciales" };
  }

  // 4. Crear la sesión (cookie) y dejar constancia en la bitácora.
  await crearSesion("internal", usuario.id);
  await registrarAuditoria({ actorType: "internal", actorId: usuario.id, action: "login", ip });

  return { ok: true, debeCambiar: usuario.mustChangePassword };
}
