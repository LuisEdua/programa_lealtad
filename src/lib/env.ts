import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas con Zod.
 *
 * Ninguna empieza con NEXT_PUBLIC_, así que Next.js nunca las incluye en el
 * código del navegador. Este archivo solo debe importarse desde código de servidor.
 *
 * Cada variable se valida cuando alguien la pide (no todas a la vez): así, por
 * ejemplo, el login funciona aunque todavía no esté configurado Vercel Blob.
 */
const esquemas = {
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "debe ser una URL de Postgres"),
  FAKEAPI_KEY: z.string().min(1, "es obligatoria"),
  // Un secreto corto se adivina fácil: pedimos al menos 32 caracteres.
  CRON_SECRET: z.string().min(32, "debe tener al menos 32 caracteres"),
  BLOB_READ_WRITE_TOKEN: z.string().min(1, "es obligatorio"),
};

export type NombreVariable = keyof typeof esquemas;

/**
 * Lee y valida una variable. Si falta o es inválida, lanza un error que dice
 * QUÉ variable está mal, pero nunca su valor (podría ser un secreto).
 */
export function leerVariable(
  nombre: NombreVariable,
  origen: Record<string, string | undefined> = process.env,
): string {
  const resultado = esquemas[nombre].safeParse(origen[nombre]);
  if (!resultado.success) {
    const motivo = origen[nombre] ? resultado.error.issues[0]?.message : "no está definida";
    throw new Error(`Variable de entorno inválida -> ${nombre}: ${motivo}`);
  }
  return resultado.data;
}
