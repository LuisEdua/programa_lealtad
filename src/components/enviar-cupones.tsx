"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";

type Resultado = { recompensa: string; enLista: number; enviados: number; omitidos: number; venceEl: string | null };

/**
 * "Enviar cupón a todos" en las listas de riesgo y cumpleaños. Solo elige el descuento:
 * a quién se le envía lo decide el servidor con la misma lista que se ve en pantalla.
 */
export function EnviarCupones(props: {
  lista: "riesgo" | "cumpleanos";
  vista?: "mes" | "corte";
  total: number;
  descuentos: { id: number; name: string; validityDays: number | null }[];
}) {
  const router = useRouter();
  const [rewardId, setRewardId] = useState(props.descuentos[0]?.id ?? 0);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (props.descuentos.length === 0) {
    return <p className="sutil">Para enviar cupones, crea primero una recompensa de descuento activa en el catálogo.</p>;
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const elegido = props.descuentos.find((d) => d.id === rewardId);
    if (!confirm(`¿Enviar "${elegido?.name}" a los ${props.total} clientes de esta lista? Quien ya tenga uno vigente se omite.`)) {
      return;
    }
    setMensaje(null);
    setEnviando(true);
    const r = await llamarApi<Resultado>("/api/panel/cupones/regalo", "POST", {
      lista: props.lista,
      ...(props.vista ? { vista: props.vista } : {}),
      rewardId,
    });
    setEnviando(false);
    if (!r.ok) return setMensaje({ ok: false, texto: r.error });
    const { enviados, omitidos, venceEl } = r.datos;
    setMensaje({
      ok: true,
      texto:
        `${enviados} cupón(es) enviados` +
        (venceEl ? `, vencen el ${venceEl}` : "") +
        (omitidos > 0 ? `. ${omitidos} cliente(s) ya tenían uno vigente.` : "."),
    });
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="fila-formulario">
      <label>
        Cupón de regalo{" "}
        <select value={rewardId} onChange={(e) => setRewardId(Number(e.target.value))}>
          {props.descuentos.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={enviando || props.total === 0}>
        {enviando ? "Enviando…" : `Enviar a los ${props.total}`}
      </button>
      {mensaje && (
        <p className={mensaje.ok ? "exito" : "error"} role="status">
          {mensaje.texto}
        </p>
      )}
    </form>
  );
}
