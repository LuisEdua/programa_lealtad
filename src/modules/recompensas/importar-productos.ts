/**
 * Importa el catálogo `/products` de fakeapi.dev como base del catálogo de recompensas.
 *
 * Lo verificado en la respuesta real (2026-12-03, 1,000 productos en 10 páginas):
 *   { id, title, description, price: 105.72, stock: 359, thumbnail: "https://picsum.photos/...", ... }
 *   price y stock llegan como número; stock va de 0 a 500; no trae moneda.
 *
 * Cómo se convierte cada producto:
 * - Recompensa de tipo "product", con su nombre, descripción, foto (thumbnail) y stock.
 * - Puntos = 1 punto por cada peso de su precio. Como se gana 1 punto por cada 10 MXN pagados,
 *   un producto cuesta lo que se gana gastando 10 veces su precio (regresa el 10 %).
 *   El precio no trae moneda: se toma como USD, la moneda más común en /payments, con el
 *   tipo de cambio del PDF (18.50).
 * - Se importa INACTIVA: el catálogo del portal no se llena con 1,000 productos de golpe.
 *   El equipo revisa y activa los que quiera ofrecer (puede ajustar puntos o stock antes).
 * - Nivel mínimo Bronce y sin límite por cliente (se pueden editar después).
 *
 * Volver a importar solo agrega los productos nuevos: `source_product_id` es único y lo que
 * ya existe no se toca (ni puntos, ni stock, ni si está activa), para no pisar lo que editó el equipo.
 */
import { z } from "zod";
import { getDb } from "@/db";
import { enLotes } from "@/db/lotes";
import { rewards } from "@/db/schema";
import { leerVariable } from "@/lib/env";
import { convertirAMxn } from "@/modules/puntos/moneda";
import { ClienteFakeApi } from "@/modules/sync/cliente-fakeapi";

const MONEDA_DEL_PRECIO = "USD";

// Solo lo que usamos. Acepta números como texto, por si la fuente cambia (como pasa en /orders).
const esquemaProducto = z.object({
  id: z.coerce.number().int().positive(),
  title: z.string().trim().min(1),
  description: z.string().nullish(),
  price: z.coerce.number().positive(),
  stock: z.coerce.number().int().min(0),
  thumbnail: z.string().nullish(),
});

/** Puntos para canjear un producto: 1 por cada peso de su precio en MXN, hacia arriba. */
export function puntosPorPrecio(precio: number): number | null {
  const mxn = convertirAMxn(precio, MONEDA_DEL_PRECIO);
  if (mxn === null || mxn <= 0) return null;
  return Math.ceil(mxn);
}

/** Solo URLs https: la foto se muestra tal cual en el panel y el portal. */
function fotoSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export type RecompensaImportada = typeof rewards.$inferInsert;

/** Convierte un registro crudo de /products en una fila de `rewards`, o null si no se puede leer. */
export function productoARecompensa(crudo: unknown): RecompensaImportada | null {
  const r = esquemaProducto.safeParse(crudo);
  if (!r.success) return null;
  const p = r.data;
  const puntos = puntosPorPrecio(p.price);
  if (puntos === null) return null;
  return {
    type: "product",
    name: p.title.slice(0, 255),
    description: p.description?.trim().slice(0, 2000) || null,
    photoUrl: fotoSegura(p.thumbnail),
    pointsRequired: puntos,
    stock: p.stock,
    minLevel: "Bronce",
    perClientLimit: null,
    isActive: false,
    sourceProductId: p.id,
  };
}

export type ResultadoImportacion = {
  descargados: number;
  nuevos: number;
  yaExistian: number;
  descartados: number;
  requests: number;
};

/** Descarga /products y agrega al catálogo los que todavía no estén. */
export async function importarProductos(): Promise<ResultadoImportacion> {
  const cliente = new ClienteFakeApi({ apiKey: leerVariable("FAKEAPI_KEY") });
  const crudos = await cliente.descargarTodo("products");

  const filas: RecompensaImportada[] = [];
  for (const crudo of crudos) {
    const fila = productoARecompensa(crudo);
    if (fila) filas.push(fila);
  }

  // Todo o nada; los que ya existen se saltan por el índice único de source_product_id.
  const nuevos = await getDb().transaction(async (tx) => {
    let insertados = 0;
    for (const lote of enLotes(filas)) {
      const r = await tx
        .insert(rewards)
        .values(lote)
        .onConflictDoNothing({ target: rewards.sourceProductId })
        .returning({ id: rewards.id });
      insertados += r.length;
    }
    return insertados;
  });

  const resultado = {
    descargados: crudos.length,
    nuevos,
    yaExistian: filas.length - nuevos,
    descartados: crudos.length - filas.length,
    requests: cliente.requests,
  };
  console.log(
    `Importar productos: ${resultado.descargados} descargados, ${resultado.nuevos} nuevos (inactivos), ` +
      `${resultado.yaExistian} ya estaban, ${resultado.descartados} descartados, ${resultado.requests} requests.`,
  );
  return resultado;
}
