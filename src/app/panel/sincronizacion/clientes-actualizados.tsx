"use client";

import Link from "next/link";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";
import type { Meta } from "@/lib/paginacion";

export type ClienteApi = {
  cliente_id: number;
  nombre: string;
  correo: string;
  nivel: string;
  puntos: number;
  puntos_disponibles: number;
  gasto_12m?: number; // solo con "ver_montos"
  en_riesgo: boolean;
  dias_sin_actividad: number | null;
};
export type PaginaClientes = { data: ClienteApi[]; meta: Meta };

const numero = (n: number) => n.toLocaleString("es-MX");
const pesos = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

// Tabla de clientes con los puntos recién recalculados. La página 1 llega en la respuesta
// de la sincronización; las siguientes se piden a GET /api/panel/clientes?page=N.
export function ClientesActualizados({ inicial }: { inicial: PaginaClientes }) {
  const [pagina, setPagina] = useState(inicial);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { meta } = pagina;
  const conMontos = pagina.data.some((c) => c.gasto_12m !== undefined);

  async function ir(n: number) {
    setCargando(true);
    setError(null);
    const r = await llamarApi<PaginaClientes>(`/api/panel/clientes?page=${n}&per_page=${meta.per_page}`, "GET");
    setCargando(false);
    if (r.ok) setPagina(r.datos);
    else setError(r.error);
  }

  const desde = (meta.page - 1) * meta.per_page + 1;
  const hasta = Math.min(meta.page * meta.per_page, meta.total);

  return (
    <section className="tarjeta">
      <div className="encabezado">
        <h2>Clientes actualizados</h2>
        <span className="sutil">
          {numero(desde)}–{numero(hasta)} de {numero(meta.total)} · página {meta.page} de {meta.total_pages}
        </span>
      </div>
      <div className="tabla desplazable" aria-busy={cargando}>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Cliente</th>
              <th>Nivel</th>
              <th className="numero">Puntos</th>
              <th className="numero">Disponibles</th>
              {conMontos && <th className="numero">Gasto 12 m</th>}
              <th>Riesgo</th>
            </tr>
          </thead>
          <tbody>
            {pagina.data.map((c) => (
              <tr key={c.cliente_id}>
                <td className="sutil">{c.cliente_id}</td>
                <td>
                  <Link href={`/panel/clientes/${c.cliente_id}`}>{c.nombre}</Link>
                </td>
                <td>
                  <span className={`nivel nivel-${c.nivel}`}>{c.nivel}</span>
                </td>
                <td className="numero">{numero(c.puntos)}</td>
                <td className="numero">{numero(c.puntos_disponibles)}</td>
                {conMontos && <td className="numero">{pesos(c.gasto_12m ?? 0)}</td>}
                <td>{c.en_riesgo ? <span className="etiqueta alerta">{c.dias_sin_actividad} días</span> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="paginacion">
        {error ? <p className="error">{error}</p> : <span />}
        <div className="paginacion-botones">
          <button type="button" className="secundario" disabled={cargando || meta.page <= 1} onClick={() => ir(meta.page - 1)}>
            ← Anterior
          </button>
          <button type="button" className="secundario" disabled={cargando || !meta.has_more} onClick={() => ir(meta.page + 1)}>
            Siguiente →
          </button>
        </div>
      </div>
    </section>
  );
}
