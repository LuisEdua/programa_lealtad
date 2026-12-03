import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compara dos secretos en tiempo constante. Una comparación normal (===) se
 * detiene en el primer carácter distinto, y midiendo el tiempo se podría
 * adivinar el secreto letra por letra. Comparamos los SHA-256 para que ambos
 * lados tengan el mismo largo (timingSafeEqual lo exige).
 */
export function secretosIguales(recibido: string, esperado: string): boolean {
  const a = createHash("sha256").update(recibido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}
