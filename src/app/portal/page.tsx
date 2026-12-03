import Link from "next/link";
import { entero, pesos, TIPO_MOVIMIENTO } from "@/lib/formato";
import { obtenerDetalleCliente } from "@/modules/clientes/consultas";
import { requerirCliente } from "@/modules/portal/guardas";
import { faltaParaSiguienteNivel } from "@/modules/puntos/reglas";
import { textoACentavos } from "@/modules/puntos/recalcular";

// Inicio del portal: puntos disponibles, nivel, cuánto falta para el siguiente e historial.
// El id del cliente sale de la sesión; esta página no recibe ningún id.
export default async function InicioPortal() {
  const { clientId } = await requerirCliente();
  const cliente = await obtenerDetalleCliente(clientId);
  if (!cliente) return <p>No encontramos tu cuenta.</p>;

  const progreso = faltaParaSiguienteNivel(textoACentavos(cliente.gasto12m));

  return (
    <>
      <h1>Hola, {cliente.name}</h1>
      <div className="cifras">
        <div className="tarjeta">
          <span>Puntos disponibles</span>
          <strong>{entero(cliente.puntosDisponibles)}</strong>
        </div>
        <div className="tarjeta">
          <span>Tu nivel</span>
          <strong>
            <span className={`nivel nivel-${cliente.nivel}`}>{cliente.nivel}</span>
          </strong>
          {progreso.siguiente ? (
            <small>
              Te faltan {pesos(progreso.faltaCentavos / 100)} en compras para {progreso.siguiente}
            </small>
          ) : (
            <small>Estás en el nivel más alto</small>
          )}
        </div>
        <div className="tarjeta">
          <span>Compras últimos 12 meses</span>
          <strong>{pesos(cliente.gasto12m)}</strong>
        </div>
      </div>
      <p>
        <Link href="/portal/recompensas">Ver recompensas →</Link>
      </p>

      <h2>Historial de puntos</h2>
      {cliente.movimientos.length === 0 ? (
        <p>Todavía no tienes movimientos.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Movimiento</th>
              <th>Referencia</th>
              <th className="numero">Puntos</th>
            </tr>
          </thead>
          <tbody>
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
    </>
  );
}
