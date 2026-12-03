/**
 * Tokens de API para los endpoints de validación (/api/fidelizacion/*).
 * El token se muestra una sola vez al generarlo; en la base solo queda su SHA-256.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { apiTokens, internalUsers } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio } from "@/lib/http";
import { generarToken, hashToken } from "@/modules/auth/tokens";
import type { UsuarioActual } from "./acceso";

export const esquemaNuevoToken = z.object({
  name: z.string().trim().min(2, "mínimo 2 caracteres").max(255),
});

// Prefijo visible para reconocer el token si aparece en algún lado (ej. "leal_AbC...").
const PREFIJO = "leal_";

/** Lista de tokens. Nunca incluye el hash ni el token. */
export async function listarTokens() {
  return getDb()
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      createdAt: apiTokens.createdAt,
      createdBy: internalUsers.name,
      lastUsedAt: apiTokens.lastUsedAt,
      revokedAt: apiTokens.revokedAt,
    })
    .from(apiTokens)
    .innerJoin(internalUsers, eq(internalUsers.id, apiTokens.createdBy))
    .orderBy(desc(apiTokens.createdAt));
}

export async function generarTokenApi(nombre: string, actor: UsuarioActual, ip: string | null) {
  const token = PREFIJO + generarToken();
  const [creado] = await getDb()
    .insert(apiTokens)
    .values({ name: nombre, tokenHash: hashToken(token), createdBy: actor.id })
    .returning({ id: apiTokens.id });

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "generar_token_api",
    target: `api_token:${creado!.id}`,
    detail: { name: nombre },
    ip,
  });
  return { id: creado!.id, token };
}

/** Revoca un token. Revocar uno ya revocado no hace nada (idempotente). */
export async function revocarTokenApi(id: number, actor: UsuarioActual, ip: string | null) {
  const db = getDb();
  const [existe] = await db.select({ id: apiTokens.id }).from(apiTokens).where(eq(apiTokens.id, id));
  if (!existe) throw new ErrorDeNegocio("Token no encontrado", 404);

  await db
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiTokens.id, id), isNull(apiTokens.revokedAt)));

  await registrarAuditoria({
    actorType: "internal",
    actorId: actor.id,
    action: "revocar_token_api",
    target: `api_token:${id}`,
    ip,
  });
}
