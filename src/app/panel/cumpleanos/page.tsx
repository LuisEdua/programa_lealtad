import Link from "next/link";
import { EnviarCupones } from "@/components/enviar-cupones";
import { Paginacion } from "@/components/paginacion";
import { entero, fechaLarga } from "@/lib/formato";
import { numeroDePagina, paginar } from "@/lib/paginacion";
import { listarCumpleanos, ventanaDeCumpleanos } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { descuentosParaRegalar } from "@/modules/recompensas/regalos";

const POR_PAGINA = 25;

// Cumpleaños, paginados (?pagina=N). Dos vistas (?vista=):
//  - por defecto: de hoy (hora de México) a la misma fecha del mes siguiente;
//  - "corte": la ventana del PDF, 30 de abril a 7 de mayo de 2026 (la misma que la API de validación).
export default async function PaginaCumpleanos({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string | string[]; pagina?: string | string[] }>;
}) {
  const usuario = await requerirPermiso(PERMISOS.VER_LISTAS);
  const { vista, pagina } = await searchParams;
  const esCorte = vista === "corte";
  const ventana = ventanaDeCumpleanos(vista);
  // La lista completa es chica (se arma en memoria); solo se muestra una página.
  const { data: filas, meta } = paginar(await listarCumpleanos(ventana), {
    page: numeroDePagina(pagina),
    perPage: POR_PAGINA,
  });
  const puedeVerCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);
  // El botón solo se muestra con el permiso; la API lo vuelve a revisar (403).
  const descuentos = usuario.permisos.has(PERMISOS.ENVIAR_CUPONES) ? await descuentosParaRegalar() : null;
  const parametros: Record<string, string> = esCorte ? { vista: "corte" } : {};

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Cumpleaños</h1>
          <p className="sutil">
            {entero(meta.total)} cliente(s) cumplen años del {fechaLarga(ventana.desde)} al {fechaLarga(ventana.hasta)}.
          </p>
        </div>
        {usuario.permisos.has(PERMISOS.EXPORTAR_CSV) && (
          <a className="boton secundario" href={`/api/panel/reportes/cumpleanos${esCorte ? "?vista=corte" : ""}`}>
            Descargar CSV
          </a>
        )}
      </div>

      <nav className="pestanas" aria-label="Periodo">
        <Link href="/panel/cumpleanos" className={esCorte ? "" : "activa"} aria-current={esCorte ? undefined : "page"}>
          Próximo mes
        </Link>
        <Link
          href="/panel/cumpleanos?vista=corte"
          className={esCorte ? "activa" : ""}
          aria-current={esCorte ? "page" : undefined}
        >
          Al corte del PDF (30 abr – 7 may)
        </Link>
      </nav>

      {descuentos && (
        <EnviarCupones lista="cumpleanos" vista={esCorte ? "corte" : "mes"} total={meta.total} descuentos={descuentos} />
      )}

      {filas.length === 0 ? (
        <p className="vacio">{meta.total === 0 ? "Nadie cumple años en este periodo." : "No hay clientes en esta página."}</p>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Correo</th>
                <th>Nacimiento</th>
                <th>Cumpleaños</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((c) => (
                <tr key={c.id}>
                  <td className="sutil">{c.id}</td>
                  <td>{puedeVerCliente ? <Link href={`/panel/clientes/${c.id}`}>{c.name}</Link> : c.name}</td>
                  <td className="sutil">{c.email}</td>
                  <td>{c.dob}</td>
                  <td>{fechaLarga(c.fechaCumpleanos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacion ruta="/panel/cumpleanos" meta={meta} parametros={parametros} />
    </>
  );
}
