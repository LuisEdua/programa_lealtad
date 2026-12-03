import Link from "next/link";
import { CasillaCliente, EnviarCupones, MarcarPagina } from "@/components/enviar-cupones";
import { Paginacion } from "@/components/paginacion";
import { entero, fechaLarga } from "@/lib/formato";
import { numeroDePagina, paginar } from "@/lib/paginacion";
import { listarCumpleanos, ventanaDeCumpleanos } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { correoConfigurado } from "@/modules/correo/brevo";
import { descuentosParaRegalar, regalosDelUltimoMes } from "@/modules/recompensas/regalos";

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
  const lista = await listarCumpleanos(ventana);
  const { data: filas, meta } = paginar(lista, {
    page: numeroDePagina(pagina),
    perPage: POR_PAGINA,
  });
  const puedeVerCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);
  // El envío solo se muestra con el permiso; la API lo vuelve a revisar (403).
  const puedeEnviar = usuario.permisos.has(PERMISOS.ENVIAR_CUPONES);
  const descuentos = puedeEnviar ? await descuentosParaRegalar() : [];
  // Quién de TODA la lista recibió un cupón de regalo en el último mes (se marca y se excluye).
  const recibieron = await regalosDelUltimoMes(lista.map((c) => c.id));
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

      {puedeEnviar ? (
        <EnviarCupones
          lista="cumpleanos"
          vista={esCorte ? "corte" : "mes"}
          elegibles={meta.total - recibieron.size}
          descuentos={descuentos}
          correoDisponible={correoConfigurado()}
        />
      ) : (
        <p className="sutil">Para enviar cupones de regalo, tu rol necesita el permiso “Enviar cupones de regalo”.</p>
      )}

      {filas.length === 0 ? (
        <p className="vacio">{meta.total === 0 ? "Nadie cumple años en este periodo." : "No hay clientes en esta página."}</p>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr>
                {puedeEnviar && (
                  <th>
                    <MarcarPagina />
                  </th>
                )}
                <th>#</th>
                <th>Cliente</th>
                <th>Correo</th>
                <th>Nacimiento</th>
                <th>Cumpleaños</th>
                <th>Cupón de regalo (último mes)</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((c) => (
                <tr key={c.id}>
                  {puedeEnviar && (
                    <td>
                      <CasillaCliente id={c.id} yaRecibio={recibieron.has(c.id)} />
                    </td>
                  )}
                  <td className="sutil">{c.id}</td>
                  <td>{puedeVerCliente ? <Link href={`/panel/clientes/${c.id}`}>{c.name}</Link> : c.name}</td>
                  <td className="sutil">{c.email}</td>
                  <td>{c.dob}</td>
                  <td>{fechaLarga(c.fechaCumpleanos)}</td>
                  <td>{recibieron.has(c.id) ? `Enviado el ${recibieron.get(c.id)}` : "—"}</td>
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
