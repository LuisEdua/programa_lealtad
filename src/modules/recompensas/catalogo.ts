/**
 * Catálogo de recompensas (lo administra el equipo interno con "gestionar_catalogo").
 *
 * Dos tipos, con campos propios (sección 5):
 * - product:  stock finito. Al canjear se crea un canje pendiente de entrega.
 * - discount: porcentaje o monto fijo, compra mínima opcional y vigencia en días.
 *             Al canjear se emite un cupón. Su stock puede ser ilimitado (null).
 *
 * Las reglas también están como CHECK en la base: si este código se equivocara,
 * Postgres rechazaría la fila.
 */
import { del, put } from "@vercel/blob";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { redemptions, rewards } from "@/db/schema";
import { leerVariable } from "@/lib/env";
import { ErrorDeNegocio } from "@/lib/http";
import { NIVELES, type Nivel } from "@/modules/puntos/reglas";
import { motivoParaNoCanjear } from "./reglas-canje";

// ───────────── Validación ─────────────

const textoOpcional = z
  .string()
  .trim()
  .max(2000)
  .nullable()
  .optional()
  .transform((v) => (v ? v : null)); // "" → null

const comunes = {
  name: z.string().trim().min(1, "Escribe un nombre").max(255),
  description: textoOpcional,
  pointsRequired: z.number().int().positive("Los puntos deben ser mayores a 0").max(10_000_000),
  minLevel: z.enum(NIVELES),
  perClientLimit: z.number().int().positive("El límite debe ser mayor a 0").nullable(),
  isActive: z.boolean(),
};

const producto = z.object({
  type: z.literal("product"),
  ...comunes,
  stock: z.number().int().min(0, "El stock no puede ser negativo"),
});

const descuento = z
  .object({
    type: z.literal("discount"),
    ...comunes,
    stock: z.number().int().min(0, "El stock no puede ser negativo").nullable(), // null = ilimitado
    discountType: z.enum(["percentage", "fixed"]),
    discountValue: z.number().positive("El valor del descuento debe ser mayor a 0").max(1_000_000),
    minPurchase: z.number().min(0).max(10_000_000).nullable(),
    validityDays: z.number().int().positive("La vigencia debe ser de al menos 1 día").max(3650),
  })
  .refine((d) => d.discountType !== "percentage" || d.discountValue <= 100, {
    message: "Un porcentaje no puede pasar de 100",
    path: ["discountValue"],
  });

export const esquemaRecompensa = z.discriminatedUnion("type", [producto, descuento]);
export type DatosRecompensa = z.infer<typeof esquemaRecompensa>;

/** Convierte lo validado en columnas de la tabla. Los montos van como texto "123.45". */
function aColumnas(d: DatosRecompensa) {
  const base = {
    type: d.type,
    name: d.name,
    description: d.description,
    pointsRequired: d.pointsRequired,
    minLevel: d.minLevel,
    perClientLimit: d.perClientLimit,
    isActive: d.isActive,
    stock: d.stock,
  };
  if (d.type === "product") {
    return { ...base, discountType: null, discountValue: null, minPurchase: null, validityDays: null };
  }
  return {
    ...base,
    discountType: d.discountType,
    discountValue: d.discountValue.toFixed(2),
    minPurchase: d.minPurchase === null ? null : d.minPurchase.toFixed(2),
    validityDays: d.validityDays,
  };
}

// ───────────── Escritura ─────────────

export async function crearRecompensa(datos: DatosRecompensa): Promise<{ id: number }> {
  const [fila] = await getDb().insert(rewards).values(aColumnas(datos)).returning({ id: rewards.id });
  return fila!;
}

/** Edita una recompensa. El tipo no cambia: ya puede haber canjes o cupones de ese tipo. */
export async function editarRecompensa(id: number, datos: DatosRecompensa): Promise<void> {
  await getDb().transaction(async (tx) => {
    // Bloquea la fila: un canje simultáneo espera a que termine la edición del stock.
    const [actual] = await tx.select({ type: rewards.type }).from(rewards).where(eq(rewards.id, id)).for("update");
    if (!actual) throw new ErrorDeNegocio("Recompensa no encontrada", 404);
    if (actual.type !== datos.type) throw new ErrorDeNegocio("No se puede cambiar el tipo de una recompensa", 409);
    await tx
      .update(rewards)
      .set({ ...aColumnas(datos), updatedAt: new Date() })
      .where(eq(rewards.id, id));
  });
}

// ───────────── Foto (Vercel Blob) ─────────────

export const TAMANO_MAXIMO_FOTO = 2 * 1024 * 1024; // 2 MB

/**
 * Reconoce el tipo de imagen por sus primeros bytes ("magic bytes"), no por el nombre
 * ni por lo que diga el navegador, que se pueden falsificar. null si no es JPEG, PNG o WebP.
 */
export function tipoDeImagen(bytes: Uint8Array): { contentType: string; extension: string } | null {
  const empieza = (firma: number[], desde = 0) => firma.every((b, i) => bytes[desde + i] === b);
  if (empieza([0xff, 0xd8, 0xff])) return { contentType: "image/jpeg", extension: "jpg" };
  if (empieza([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { contentType: "image/png", extension: "png" };
  // WebP: "RIFF" + 4 bytes de tamaño + "WEBP"
  if (empieza([0x52, 0x49, 0x46, 0x46]) && empieza([0x57, 0x45, 0x42, 0x50], 8)) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

/** Sube la foto a Vercel Blob, guarda su URL y borra la anterior. */
export async function subirFotoRecompensa(id: number, archivo: File): Promise<{ photoUrl: string }> {
  if (archivo.size === 0) throw new ErrorDeNegocio("El archivo está vacío", 400);
  if (archivo.size > TAMANO_MAXIMO_FOTO) throw new ErrorDeNegocio("La foto debe pesar 2 MB o menos", 400);

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipo = tipoDeImagen(bytes);
  if (!tipo) throw new ErrorDeNegocio("La foto debe ser JPEG, PNG o WebP", 400);

  const db = getDb();
  const [actual] = await db.select({ photoUrl: rewards.photoUrl }).from(rewards).where(eq(rewards.id, id));
  if (!actual) throw new ErrorDeNegocio("Recompensa no encontrada", 404);

  const token = leerVariable("BLOB_READ_WRITE_TOKEN");
  const blob = await put(`recompensas/${id}.${tipo.extension}`, Buffer.from(bytes), {
    access: "public",
    addRandomSuffix: true, // un nombre nuevo en cada subida: el navegador no muestra la foto vieja en caché
    contentType: tipo.contentType,
    token,
  });
  await db.update(rewards).set({ photoUrl: blob.url, updatedAt: new Date() }).where(eq(rewards.id, id));

  // La foto anterior ya no se usa. Si borrarla falla, no pasa nada grave: solo ocupa espacio.
  if (actual.photoUrl) await del(actual.photoUrl, { token }).catch(() => undefined);
  return { photoUrl: blob.url };
}

// ───────────── Lectura ─────────────

/** Todas las recompensas con cuántos canjes vigentes tienen (panel). */
export async function listarRecompensas() {
  const db = getDb();
  const [lista, conteos] = await Promise.all([
    db.select().from(rewards).orderBy(asc(rewards.id)),
    db
      .select({ rewardId: redemptions.rewardId, total: count() })
      .from(redemptions)
      .where(ne(redemptions.status, "cancelled"))
      .groupBy(redemptions.rewardId),
  ]);
  const porRecompensa = new Map(conteos.map((c) => [c.rewardId, c.total]));
  return lista.map((r) => ({ ...r, canjes: porRecompensa.get(r.id) ?? 0 }));
}

export type RecompensaPortal = {
  id: number;
  type: string;
  name: string;
  description: string | null;
  photoUrl: string | null;
  pointsRequired: number;
  stock: number | null;
  minLevel: string;
  discountType: string | null;
  discountValue: string | null;
  minPurchase: string | null;
  validityDays: number | null;
  motivo: string | null; // por qué este cliente NO puede canjearla (null = sí puede)
};

/**
 * Catálogo activo para un cliente, con el motivo por el que no podría canjear cada una.
 * Es solo para mostrar: la decisión real se toma otra vez dentro de la transacción del canje.
 */
export async function catalogoParaCliente(
  clientId: number,
  nivel: Nivel,
  puntosDisponibles: number,
): Promise<RecompensaPortal[]> {
  const db = getDb();
  const [lista, previos] = await Promise.all([
    db.select().from(rewards).where(eq(rewards.isActive, true)).orderBy(asc(rewards.pointsRequired), asc(rewards.id)),
    db
      .select({ rewardId: redemptions.rewardId, total: count() })
      .from(redemptions)
      .where(and(eq(redemptions.clientId, clientId), ne(redemptions.status, "cancelled")))
      .groupBy(redemptions.rewardId),
  ]);
  const canjesPorRecompensa = new Map(previos.map((p) => [p.rewardId, p.total]));

  return lista.map((r) => ({
    id: r.id,
    type: r.type,
    name: r.name,
    description: r.description,
    photoUrl: r.photoUrl,
    pointsRequired: r.pointsRequired,
    stock: r.stock,
    minLevel: r.minLevel,
    discountType: r.discountType,
    discountValue: r.discountValue,
    minPurchase: r.minPurchase,
    validityDays: r.validityDays,
    motivo: motivoParaNoCanjear({
      recompensa: { ...r, minLevel: r.minLevel as Nivel },
      nivelCliente: nivel,
      puntosDisponibles,
      canjesPrevios: canjesPorRecompensa.get(r.id) ?? 0,
    }),
  }));
}
