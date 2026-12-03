import { describirDescuento, ESTADO_CUPON, ORIGEN_CUPON } from "@/lib/formato";
import { hoyEnMexico } from "@/modules/puntos/fechas";
import { estadoCupon } from "@/modules/recompensas/reglas-canje";
import type { CuponRegaloVista } from "@/modules/recompensas/regalos";

/** Tabla de cupones de regalo de un cliente (portal y ficha del panel). No se muestra si no hay. */
export function CuponesRegalo({ cupones, titulo }: { cupones: CuponRegaloVista[]; titulo: string }) {
  if (cupones.length === 0) return null;
  const hoy = hoyEnMexico();
  return (
    <>
      <h2>{titulo}</h2>
      <table>
        <thead>
          <tr>
            <th>Motivo</th>
            <th>Descuento</th>
            <th>Cupón</th>
            <th>Estado</th>
            <th>Vence</th>
          </tr>
        </thead>
        <tbody>
          {cupones.map((c) => (
            <tr key={c.id}>
              <td>{ORIGEN_CUPON[c.origen] ?? c.origen}</td>
              <td>
                {c.recompensa}
                <br />
                {/* Sin la vigencia: la fecha de vencimiento ya está en su columna. */}
                <small>{describirDescuento({ ...c, validityDays: null })}</small>
              </td>
              <td>
                <code>{c.codigo}</code>
              </td>
              <td>{ESTADO_CUPON[estadoCupon(c.status, c.venceEl, hoy)]}</td>
              <td>{c.venceEl}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
