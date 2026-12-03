import Link from "next/link";
import { notFound } from "next/navigation";
import { entero, ESTADO_CANJE, ESTADO_CUPON, pesos, TIPO_MOVIMIENTO } from "@/lib/formato";
import { obtenerDetalleCliente, obtenerMontosCliente } from "@/modules/clientes/consultas";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { correoConfigurado } from "@/modules/correo/brevo";
import { estadoAccesoPortal } from "@/modules/portal/acceso";
import { listarCanjes } from "@/modules/recompensas/canje";
import { listarCuponesDeRegalo } from "@/modules/recompensas/regalos";
import { CuponesRegalo } from "@/components/cupones-regalo";
import { AccesoPortal } from "./acceso-portal";

// Ficha de un cliente: datos, puntos, nivel e historial (permiso "buscar_cliente").
// Gasto, pedidos y pagos solo con "ver_montos": sin ese permiso ni siquiera se consultan.
export default async function PaginaCliente({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requerirPermiso(PERMISOS.BUSCAR_CLIENTE);
  const { id: texto } = await params;
  if (!/^\d{1,9}$/.test(texto)) notFound();

  const cliente = await obtenerDetalleCliente(Number(texto));
  if (!cliente) notFound();

  const verMontos = usuario.permisos.has(PERMISOS.VER_MONTOS);
  const montos = verMontos ? await obtenerMontosCliente(cliente.id) : null;
  const gestionaAcceso = usuario.permisos.has(PERMISOS.GESTIONAR_ACCESO_PORTAL);
  const acceso = gestionaAcceso ? await estadoAccesoPortal(cliente.id) : null;
  const [canjes, regalos] = await Promise.all([listarCanjes({ clientId: cliente.id }), listarCuponesDeRegalo(cliente.id)]);

  return (
    <>
      <p>
        <Link href="/panel/clientes">← Clientes</Link>
      </p>
      <h1>
        {cliente.name} <span className={`nivel nivel-${cliente.nivel}`}>{cliente.nivel}</span>
      </h1>
      <p>
        Cliente #{cliente.id} · {cliente.email} · {cliente.phone ?? "sin teléfono"} · nacimiento{" "}
        {cliente.dob ?? "—"}
      </p>

      {cliente.enRiesgo && (
        <p className="aviso">En riesgo: {cliente.diasSinActividad} días sin actividad al corte.</p>
      )}
      {cliente.cumpleanos && <p className="aviso">Cumpleaños próximo: {cliente.cumpleanos}.</p>}

      <div className="cifras">
        <div className="tarjeta">
          <span>Puntos ganados</span>
          <strong>{entero(cliente.puntos)}</strong>
        </div>
        <div className="tarjeta">
          <span>Puntos disponibles</span>
          <strong>{entero(cliente.puntosDisponibles)}</strong>
        </div>
        {verMontos && (
          <div className="tarjeta">
            <span>Gasto 12 meses</span>
            <strong>{pesos(cliente.gasto12m)}</strong>
          </div>
        )}
        <div className="tarjeta">
          <span>Última actividad</span>
          <strong>{cliente.ultimaActividad ?? "—"}</strong>
          {cliente.diasSinActividad !== null && <small>{cliente.diasSinActividad} días antes del corte</small>}
        </div>
      </div>

      {acceso && (
        <section className="tarjeta">
          <h2>Acceso al portal</h2>
          <p>
            {acceso.status === "active"
              ? `Activo · contraseña generada el ${acceso.passwordGeneratedAt?.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) ?? "—"}${acceso.mustChangePassword ? " · pendiente de cambio por el cliente" : ""}`
              : "Sin acceso todavía."}
          </p>
          <AccesoPortal
            clientId={cliente.id}
            email={cliente.email}
            activo={acceso.status === "active"}
            correoDisponible={correoConfigurado()}
          />
        </section>
      )}

      <h2>Canjes</h2>
      {canjes.length === 0 ? (
        <p>Sin canjes.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Recompensa</th>
              <th className="numero">Puntos</th>
              <th>Estado</th>
              <th>Cupón</th>
            </tr>
          </thead>
          <tbody>
            {canjes.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>{c.recompensa}</td>
                <td className="numero">{entero(c.puntos)}</td>
                <td>{ESTADO_CANJE[c.status] ?? c.status}</td>
                <td>{c.cupon ? `${c.cupon.codigo} · ${ESTADO_CUPON[c.cupon.estado]}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <CuponesRegalo cupones={regalos} titulo="Cupones de regalo" />

      <h2>Historial de puntos</h2>
      {cliente.movimientos.length === 0 ? (
        <p>Sin movimientos.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Tipo</th>
              <th>Referencia</th>
              <th className="numero">Puntos</th>
            </tr>
          </thead>
          <tbody>
            {/* Más recientes primero. */}
            {[...cliente.movimientos].reverse().map((m) => (
              <tr key={`${m.tipo}|${m.referencia}`}>
                <td>{m.fecha}</td>
                <td>{TIPO_MOVIMIENTO[m.tipo] ?? m.tipo}</td>
                <td>{m.referencia}</td>
                <td className={`numero ${m.puntos < 0 ? "negativo" : ""}`}>
                  {m.puntos > 0 ? "+" : ""}
                  {entero(m.puntos)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {montos && (
        <>
          <h2>Pagos</h2>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th className="numero">Monto</th>
                <th className="numero">MXN</th>
              </tr>
            </thead>
            <tbody>
              {montos.pagos.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.fecha}</td>
                  <td>{p.status}</td>
                  <td className="numero">
                    {p.amount} {p.currency}
                  </td>
                  <td className="numero">{pesos(p.mxnAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>Pedidos</h2>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th>Pago</th>
                <th className="numero">Total</th>
              </tr>
            </thead>
            <tbody>
              {montos.pedidos.map((o) => (
                <tr key={o.id}>
                  <td>{o.id}</td>
                  <td>{o.fecha}</td>
                  <td>{o.status}</td>
                  <td>{o.paymentStatus}</td>
                  {/* La fuente no dice en qué moneda está el total (docs/inconsistencias.md #9). */}
                  <td className="numero">{o.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
