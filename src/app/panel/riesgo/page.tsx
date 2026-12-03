import Link from "next/link";
import { CasillaCliente, EnviarCupones, MarcarPagina } from "@/components/enviar-cupones";
import { Paginacion } from "@/components/paginacion";
import { entero } from "@/lib/formato";
import { numeroDePagina, paginar } from "@/lib/paginacion";
import { listarEnRiesgo } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { correoConfigurado } from "@/modules/correo/brevo";
import { descuentosParaRegalar, regalosDelUltimoMes } from "@/modules/recompensas/regalos";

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
  const lista = await listarEnRiesgo();
  const { data: filas, meta } = paginar(lista, { page: numeroDePagina(pagina), perPage: POR_PAGINA });
  const puedeVerCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);
  // El envío solo se muestra con el permiso; la API lo vuelve a revisar (403).
  const puedeEnviar = usuario.permisos.has(PERMISOS.ENVIAR_CUPONES);
  const descuentos = puedeEnviar ? await descuentosParaRegalar() : [];
  // Quién de TODA la lista recibió un cupón de regalo en el último mes (se marca y se excluye).
  const recibieron = await regalosDelUltimoMes(lista.map((c) => c.id));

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

      {puedeEnviar ? (
        <EnviarCupones
          lista="riesgo"
          elegibles={meta.total - recibieron.size}
          descuentos={descuentos}
          correoDisponible={correoConfigurado()}
        />
      ) : (
        <p className="sutil">Para enviar cupones de regalo, tu rol necesita el permiso “Enviar cupones de regalo”.</p>
      )}

      {filas.length === 0 ? (
        <p className="vacio">{meta.total === 0 ? "No hay clientes en riesgo." : "No hay clientes en esta página."}</p>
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
                <th>Última actividad</th>
                <th className="numero">Días sin actividad</th>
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
                  <td>{c.ultimaActividad}</td>
                  <td className="numero">{entero(c.diasSinActividad)}</td>
                  <td>{recibieron.has(c.id) ? `Enviado el ${recibieron.get(c.id)}` : "—"}</td>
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
