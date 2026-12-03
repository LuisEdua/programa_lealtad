import { entero, ESTADO_CANJE, ESTADO_CUPON } from "@/lib/formato";
import { requerirCliente } from "@/modules/portal/guardas";
import { CuponesRegalo } from "@/components/cupones-regalo";
import { listarCanjes } from "@/modules/recompensas/canje";
import { listarCuponesDeRegalo } from "@/modules/recompensas/regalos";

// Canjes, cupones y cupones de regalo del cliente de la sesión (filtrados por SU clientId, nunca por uno de la URL).
export default async function PaginaMisCanjes() {
  const { clientId } = await requerirCliente();
  const [canjes, regalos] = await Promise.all([listarCanjes({ clientId }), listarCuponesDeRegalo(clientId)]);

  return (
    <>
      <h1>Mis canjes</h1>
      <CuponesRegalo cupones={regalos} titulo="Cupones de regalo" />
      {regalos.length > 0 && <h2>Canjes</h2>}
      {canjes.length === 0 ? (
        <p>Todavía no has canjeado nada.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Fecha</th>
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
                <td>{c.creado.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}</td>
                <td>{c.recompensa}</td>
                <td className="numero">{entero(c.puntos)}</td>
                <td>{ESTADO_CANJE[c.status] ?? c.status}</td>
                <td>
                  {c.cupon ? (
                    <>
                      <code>{c.cupon.codigo}</code> · {ESTADO_CUPON[c.cupon.estado]} · vence {c.cupon.venceEl}
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
