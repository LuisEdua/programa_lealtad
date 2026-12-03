import { getDb } from "@/db";
import { auditLog } from "@/db/schema";

export type EventoAuditoria = {
  actorType: "internal" | "portal" | "system" | "api";
  actorId?: number | null;
  action: string; // ej. "login", "logout", "cambiar_contrasena"
  target?: string | null; // ej. "internal_user:3"
  detail?: Record<string, unknown> | null;
  ip?: string | null;
};

/** Agrega una fila a la bitácora de auditoría (nunca guardar contraseñas ni tokens aquí). */
export async function registrarAuditoria(evento: EventoAuditoria): Promise<void> {
  await getDb().insert(auditLog).values(evento);
}
