import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarRecompensas } from "@/modules/recompensas/catalogo";
import { GestionRecompensas, type RecompensaFila } from "./gestion";

export default async function PaginaRecompensas() {
  await requerirPermiso(PERMISOS.GESTIONAR_CATALOGO);
  const lista = await listarRecompensas();

  // Solo los campos que necesita el formulario (sin fechas ni ids internos de la fuente).
  const filas: RecompensaFila[] = lista.map((r) => ({
    id: r.id,
    type: r.type as RecompensaFila["type"],
    name: r.name,
    description: r.description,
    photoUrl: r.photoUrl,
    pointsRequired: r.pointsRequired,
    stock: r.stock,
    minLevel: r.minLevel,
    perClientLimit: r.perClientLimit,
    isActive: r.isActive,
    discountType: r.discountType,
    discountValue: r.discountValue,
    minPurchase: r.minPurchase,
    validityDays: r.validityDays,
    canjes: r.canjes,
  }));

  return (
    <>
      <h1>Catálogo de recompensas</h1>
      <p>Productos (se entregan) y descuentos (se emite un cupón). Las fotos se guardan en Vercel Blob.</p>
      <GestionRecompensas recompensas={filas} />
    </>
  );
}
