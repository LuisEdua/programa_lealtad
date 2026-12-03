"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";
import { ESTADO_CANJE, ESTADO_CUPON } from "@/lib/formato";

type Canje = {
  id: number;
  clientId: number;
  clienteNombre: string;
  recompensa: string;
  puntos: number;
  status: string;
  creado: string;
  cupon: { codigo: string; venceEl: string; estado: string } | null;
};

export function AplicarCupon() {
  const router = useRouter();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  async function aplicar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = evento.currentTarget;
    const codigo = String(new FormData(form).get("codigo") ?? "");
    const r = await llamarApi<{ canjeId: number | null }>("/api/panel/cupones/aplicar", "POST", { codigo });
    if (!r.ok) return setMensaje({ ok: false, texto: r.error });
    form.reset();
    const deDonde = r.datos.canjeId === null ? "cupón de regalo" : `canje #${r.datos.canjeId}`;
    setMensaje({ ok: true, texto: `Cupón aplicado (${deDonde}).` });
    router.refresh();
  }

  return (
    <form onSubmit={aplicar} className="fila-formulario">
      <input name="codigo" placeholder="LEAL-XXXX-XXXX" required maxLength={20} autoComplete="off" />
      <button type="submit">Aplicar</button>
      {mensaje && <p className={mensaje.ok ? "exito" : "error"}>{mensaje.texto}</p>}
    </form>
  );
}

export function TablaCanjes(props: { canjes: Canje[]; enlazarCliente: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function accion(c: Canje, tipo: "entregar" | "cancelar") {
    const pregunta =
      tipo === "entregar"
        ? `¿Marcar como entregado el canje #${c.id}?`
        : `¿Cancelar el canje #${c.id}? Se devuelven ${c.puntos} puntos al cliente y el stock.`;
    if (!confirm(pregunta)) return;
    setError(null);
    const r = await llamarApi(`/api/panel/canjes/${c.id}/${tipo}`, "POST");
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  if (props.canjes.length === 0) return <p>Todavía no hay canjes.</p>;
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Fecha</th>
            <th>Cliente</th>
            <th>Recompensa</th>
            <th className="numero">Puntos</th>
            <th>Estado</th>
            <th>Cupón</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {props.canjes.map((c) => {
            const puedeEntregar = c.status === "pending";
            const puedeCancelar = c.status === "pending" || (c.status === "coupon_issued" && c.cupon?.estado === "active");
            return (
              <tr key={c.id} className={c.status === "cancelled" ? "inactivo" : ""}>
                <td>{c.id}</td>
                <td>{new Date(c.creado).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}</td>
                <td>
                  {props.enlazarCliente ? <Link href={`/panel/clientes/${c.clientId}`}>{c.clienteNombre}</Link> : c.clienteNombre}
                </td>
                <td>{c.recompensa}</td>
                <td className="numero">{c.puntos}</td>
                <td>{ESTADO_CANJE[c.status] ?? c.status}</td>
                <td>
                  {c.cupon ? (
                    <>
                      <code>{c.cupon.codigo}</code>
                      <br />
                      <small>
                        {ESTADO_CUPON[c.cupon.estado]} · vence {c.cupon.venceEl}
                      </small>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="acciones">
                  {puedeEntregar && (
                    <button type="button" onClick={() => accion(c, "entregar")}>
                      Entregar
                    </button>
                  )}
                  {puedeCancelar && (
                    <button type="button" className="secundario" onClick={() => accion(c, "cancelar")}>
                      Cancelar
                    </button>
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
