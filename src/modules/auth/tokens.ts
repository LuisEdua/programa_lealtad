import { createHash, randomBytes } from "node:crypto";

/**
 * Tokens aleatorios para sesiones y para la API de validación.
 *
 * 32 bytes aleatorios = 256 bits: imposible de adivinar. Por eso basta con
 * guardar un SHA-256 del token (rápido); bcrypt es para contraseñas que
 * eligen personas, que sí se pueden adivinar.
 */
export function generarToken(): string {
  return randomBytes(32).toString("base64url"); // texto seguro para cookies y headers
}

/** SHA-256 en hexadecimal (64 caracteres). Es lo único que se guarda en la base. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
