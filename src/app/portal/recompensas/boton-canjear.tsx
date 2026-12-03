"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";

type Resultado = { canjeId: number; cupon: { codigo: string; venceEl: string } | null };

// Botón "Canjear". Si el servidor rechaza el canje, muestra su mensaje (por qué no procede).
export function BotonCanjear(props: { rewardId: number; nombre: string; puntos: number; motivo: string | null }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<Resultado | null>(null);

  async function canjear() {
    if (!confirm(`¿Canjear "${props.nombre}" por ${props.puntos} puntos?`)) return;
    setEnviando(true);
    setError(null);
    const r = await llamarApi<Resultado>("/api/portal/canjes", "POST", { rewardId: props.rewardId });
    setEnviando(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setHecho(r.datos);
    router.refresh(); // actualiza saldo y stock en pantalla
  }

  if (hecho) {
    return hecho.cupon ? (
      <p className="exito">
        ¡Listo! Tu cupón es <code>{hecho.cupon.codigo}</code>, vence el {hecho.cupon.venceEl}.
      </p>
    ) : (
      <p className="exito">¡Listo! Tu canje #{hecho.canjeId} quedó pendiente de entrega.</p>
    );
  }

  return (
    <div>
      {props.motivo ? (
        <p className="motivo">{props.motivo}</p>
      ) : (
        <button type="button" onClick={canjear} disabled={enviando}>
          {enviando ? "Canjeando..." : "Canjear"}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
