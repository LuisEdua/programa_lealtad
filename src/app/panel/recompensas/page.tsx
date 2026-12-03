import Link from "next/link";
import { Paginacion } from "@/components/paginacion";
import { entero } from "@/lib/formato";
import { numeroDePagina, paginar } from "@/lib/paginacion";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarRecompensas } from "@/modules/recompensas/catalogo";
import { GestionRecompensas, ImportarProductos, type RecompensaFila } from "./gestion";

const POR_PAGINA = 25;

// Filtro por estado (?estado=activas|inactivas). Con los productos importados (inactivos)
// el catálogo pasa de unas cuantas recompensas a más de mil.
const FILTROS = [
  { valor: undefined, texto: "Todas" },
  { valor: "activas", texto: "Activas" },
  { valor: "inactivas", texto: "Inactivas" },
] as const;

export default async function PaginaRecompensas({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string | string[]; pagina?: string | string[] }>;
}) {
  await requerirPermiso(PERMISOS.GESTIONAR_CATALOGO);
  const { estado, pagina } = await searchParams;
  const filtro = estado === "activas" || estado === "inactivas" ? estado : undefined;
  const lista = (await listarRecompensas()).filter((r) =>
    filtro === undefined ? true : r.isActive === (filtro === "activas"),
  );
  const { data, meta } = paginar(lista, { page: numeroDePagina(pagina), perPage: POR_PAGINA });

  // Solo los campos que necesita el formulario (sin fechas ni ids internos de la fuente).
  const filas: RecompensaFila[] = data.map((r) => ({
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
      <p>
        Productos (se entregan) y descuentos (se emite un cupón). Las fotos se guardan en Vercel Blob; las de los
        productos importados son las de fakeapi.dev.
      </p>
      <ImportarProductos />

      <nav className="pestanas" aria-label="Estado">
        {FILTROS.map((f) => (
          <Link
            key={f.texto}
            href={f.valor ? `/panel/recompensas?estado=${f.valor}` : "/panel/recompensas"}
            className={filtro === f.valor ? "activa" : ""}
            aria-current={filtro === f.valor ? "page" : undefined}
          >
            {f.texto}
          </Link>
        ))}
      </nav>
      <p className="sutil">{entero(meta.total)} recompensa(s).</p>

      <GestionRecompensas recompensas={filas} />
      <Paginacion ruta="/panel/recompensas" meta={meta} parametros={filtro ? { estado: filtro } : {}} />
    </>
  );
}
