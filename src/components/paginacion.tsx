import Link from "next/link";
import type { Meta } from "@/lib/paginacion";
import { entero } from "@/lib/formato";

/**
 * Controles de paginación para páginas del servidor: son enlaces normales (?pagina=N),
 * así funcionan sin JavaScript y cada página queda en la URL.
 * `parametros` conserva lo demás de la URL (por ejemplo la búsqueda ?q=).
 */
export function Paginacion({
  ruta,
  meta,
  parametros = {},
}: {
  ruta: string;
  meta: Meta;
  parametros?: Record<string, string>;
}) {
  if (meta.total === 0) return null;
  const { page, per_page, total, total_pages } = meta;

  const enlace = (n: number) => {
    const q = new URLSearchParams({ ...parametros, ...(n > 1 ? { pagina: String(n) } : {}) });
    const texto = q.toString();
    return texto ? `${ruta}?${texto}` : ruta;
  };

  // Números visibles: la primera, la última y dos alrededor de la actual; "…" en los huecos.
  const numeros: (number | "…")[] = [];
  for (let n = 1; n <= total_pages; n++) {
    if (n === 1 || n === total_pages || Math.abs(n - page) <= 2) numeros.push(n);
    else if (numeros.at(-1) !== "…") numeros.push("…");
  }

  const desde = Math.min((page - 1) * per_page + 1, total);
  const hasta = Math.min(page * per_page, total);

  return (
    <nav className="paginacion" aria-label="Paginación">
      <span className="paginacion-resumen">
        {page > total_pages
          ? `Esta página no existe (hay ${total_pages})`
          : `${entero(desde)}–${entero(hasta)} de ${entero(total)}`}
      </span>
      <div className="paginacion-botones">
        {page > 1 ? <Link href={enlace(Math.min(page - 1, total_pages))}>← Anterior</Link> : <span className="apagado">← Anterior</span>}
        {numeros.map((n, i) =>
          n === "…" ? (
            <span key={`h${i}`} className="hueco">
              …
            </span>
          ) : n === page ? (
            <span key={n} className="actual" aria-current="page">
              {n}
            </span>
          ) : (
            <Link key={n} href={enlace(n)}>
              {n}
            </Link>
          ),
        )}
        {meta.has_more ? <Link href={enlace(page + 1)}>Siguiente →</Link> : <span className="apagado">Siguiente →</span>}
      </div>
    </nav>
  );
}
