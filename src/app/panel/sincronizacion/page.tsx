import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarCorridas } from "@/modules/sync/corridas";
import { BotonSincronizar } from "./boton";

const ESTADOS: Record<string, string> = {
  running: "En curso",
  success: "Correcta",
  partial: "Parcial",
  failed: "Fallida",
};

const fecha = (d: Date | null) =>
  d ? d.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) : "—";

export default async function PaginaSincronizacion() {
  await requerirPermiso(PERMISOS.EJECUTAR_SINCRONIZACION);
  const corridas = await listarCorridas();

  return (
    <>
      <h1>Sincronización con fakeapi.dev</h1>
      <p>
        Corre sola una vez al día (Vercel Cron). Descarga clientes, pedidos y pagos y actualiza la base.
        El panel y el portal siempre leen de la base, nunca de fakeapi.dev.
      </p>
      <BotonSincronizar />

      <h2>Últimas corridas</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Origen</th>
            <th>Inicio</th>
            <th>Duración</th>
            <th>Requests</th>
            <th>Resultado</th>
            <th>Detalle</th>
          </tr>
        </thead>
        <tbody>
          {corridas.map((c) => {
            const resumen = (c.summary ?? {}) as Record<string, unknown>;
            const segundos =
              c.finishedAt && c.startedAt
                ? Math.round((c.finishedAt.getTime() - c.startedAt.getTime()) / 1000)
                : null;
            return (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>{c.source === "cron" ? "Cron" : `Manual (${c.startedBy ?? "—"})`}</td>
                <td>{fecha(c.startedAt)}</td>
                <td>{segundos === null ? "—" : `${segundos} s`}</td>
                <td>{c.requests}</td>
                <td>{ESTADOS[c.status] ?? c.status}</td>
                <td>
                  {typeof resumen.error === "string" ? (
                    <span className="error">{resumen.error}</span>
                  ) : (
                    <details>
                      <summary>Ver resumen</summary>
                      <pre>{JSON.stringify(resumen, null, 2)}</pre>
                    </details>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
