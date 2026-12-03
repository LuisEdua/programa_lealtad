import { describirDescuento, entero } from "@/lib/formato";
import { obtenerDetalleCliente } from "@/modules/clientes/consultas";
import { requerirCliente } from "@/modules/portal/guardas";
import { catalogoParaCliente } from "@/modules/recompensas/catalogo";
import { BotonCanjear } from "./boton-canjear";

// Catálogo para el cliente de la sesión. Cada recompensa dice si la puede canjear y, si no,
// por qué. Es informativo: el servidor vuelve a validar todo dentro de la transacción.
export default async function PaginaRecompensas() {
  const { clientId } = await requerirCliente();
  const cliente = await obtenerDetalleCliente(clientId);
  if (!cliente) return <p>No encontramos tu cuenta.</p>;
  const catalogo = await catalogoParaCliente(clientId, cliente.nivel, cliente.puntosDisponibles);

  return (
    <>
      <h1>Recompensas</h1>
      <p>
        Tienes <strong>{entero(cliente.puntosDisponibles)}</strong> puntos disponibles · nivel{" "}
        <span className={`nivel nivel-${cliente.nivel}`}>{cliente.nivel}</span>
      </p>
      {catalogo.length === 0 && <p>Por ahora no hay recompensas disponibles.</p>}
      <div className="catalogo">
        {catalogo.map((r) => (
          <article key={r.id} className="tarjeta recompensa">
            {r.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto de Vercel Blob, tamaño ya limitado
              <img src={r.photoUrl} alt={r.name} />
            ) : (
              <div className="sin-foto">{r.type === "discount" ? "Descuento" : "Sin foto"}</div>
            )}
            <h2>{r.name}</h2>
            {r.description && <p>{r.description}</p>}
            {r.type === "discount" && <p>{describirDescuento(r)}</p>}
            <p>
              <strong>{entero(r.pointsRequired)} puntos</strong>
              {r.minLevel !== "Bronce" && <> · nivel {r.minLevel}+</>}
              {r.stock !== null && <> · quedan {r.stock}</>}
            </p>
            <BotonCanjear rewardId={r.id} nombre={r.name} puntos={r.pointsRequired} motivo={r.motivo} />
          </article>
        ))}
      </div>
    </>
  );
}
