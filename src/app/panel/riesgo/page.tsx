import Link from "next/link";
import { EnviarCupones } from "@/components/enviar-cupones";
import { Paginacion } from "@/components/paginacion";
import { entero } from "@/lib/formato";
import { numeroDePagina, paginar } from "@/lib/paginacion";
import { listarEnRiesgo } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { descuentosParaRegalar } from "@/modules/recompensas/regalos";

const POR_PAGINA = 25;

// Clientes en riesgo, paginados (?pagina=N): al menos un pago succeeded y 90 días o más sin
// actividad al corte. La lista se calcula completa (como en la API) y aquí solo se muestra una página.
export default async function PaginaRiesgo({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string | string[] }>;
}) {
  const usuario = await requerirPermiso(PERMISOS.VER_LISTAS);
  const { pagina } = await searchParams;
  const { data: filas, meta } = paginar(await listarEnRiesgo(), { page: numeroDePagina(pagina), perPage: POR_PAGINA });
  const puedeVerCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);
  // El botón solo se muestra con el permiso; la API lo vuelve a revisar (403).
  const descuentos = usuario.permisos.has(PERMISOS.ENVIAR_CUPONES) ? await descuentosParaRegalar() : null;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Clientes en riesgo</h1>
          <p className="sutil">
            {entero(meta.total)} clientes con al menos un pago exitoso y 90 días o más sin actividad (pago exitoso o
            pedido no cancelado) al 30 de abril de 2026.
          </p>
        </div>
        {usuario.permisos.has(PERMISOS.EXPORTAR_CSV) && (
          <a className="boton secundario" href="/api/panel/reportes/riesgo">
            Descargar todos (CSV)
          </a>
        )}
      </div>

      {descuentos && <EnviarCupones lista="riesgo" total={meta.total} descuentos={descuentos} />}

      {filas.length === 0 ? (
        <p className="vacio">{meta.total === 0 ? "No hay clientes en riesgo." : "No hay clientes en esta página."}</p>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Correo</th>
                <th>Última actividad</th>
                <th className="numero">Días sin actividad</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((c) => (
                <tr key={c.id}>
                  <td className="sutil">{c.id}</td>
                  <td>{puedeVerCliente ? <Link href={`/panel/clientes/${c.id}`}>{c.name}</Link> : c.name}</td>
                  <td className="sutil">{c.email}</td>
                  <td>{c.ultimaActividad}</td>
                  <td className="numero">{entero(c.diasSinActividad)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacion ruta="/panel/riesgo" meta={meta} />
    </>
  );
}
