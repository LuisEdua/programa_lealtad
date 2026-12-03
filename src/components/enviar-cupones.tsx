"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";

/** id del formulario: las casillas de la tabla se asocian a él con el atributo `form`. */
export const FORMULARIO_CUPONES = "form-cupones";

type Resultado = {
  enviados: number;
  yaRecibieron: number;
  fueraDeLista: number;
  venceEl: string | null;
  correos: { enviados: number; fallidos: number } | null;
};

/**
 * Envío de cupones de regalo en las listas de riesgo y cumpleaños: a todos los que no
 * recibieron uno en el último mes, o solo a los seleccionados en la tabla.
 * El servidor vuelve a calcular la lista y a excluir; esto solo arma la petición.
 */
export function EnviarCupones(props: {
  lista: "riesgo" | "cumpleanos";
  vista?: "mes" | "corte";
  elegibles: number; // de toda la lista, los que no recibieron uno en el último mes
  descuentos: { id: number; name: string }[];
  correoDisponible: boolean;
}) {
  const router = useRouter();
  const [rewardId, setRewardId] = useState(props.descuentos[0]?.id ?? 0);
  const [modo, setModo] = useState<"todos" | "seleccionados">("todos");
  const [enviarCorreo, setEnviarCorreo] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (props.descuentos.length === 0) {
    return <p className="sutil">Para enviar cupones, crea primero una recompensa de descuento activa en el catálogo.</p>;
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // Las casillas viven en la tabla, pero pertenecen a este formulario (atributo form).
    const seleccion = new FormData(evento.currentTarget).getAll("clientId").map(Number);
    if (modo === "seleccionados" && seleccion.length === 0) {
      return setMensaje({ ok: false, texto: "Selecciona al menos un cliente en la tabla." });
    }
    const cuantos = modo === "todos" ? props.elegibles : seleccion.length;
    const elegido = props.descuentos.find((d) => d.id === rewardId);
    const conCorreo = enviarCorreo ? " y se les avisará por correo" : "";
    if (!confirm(`¿Enviar "${elegido?.name}" a ${cuantos} cliente(s)${conCorreo}?`)) return;

    setMensaje(null);
    setEnviando(true);
    const r = await llamarApi<Resultado>("/api/panel/cupones/regalo", "POST", {
      lista: props.lista,
      ...(props.vista ? { vista: props.vista } : {}),
      rewardId,
      destinatarios: modo === "todos" ? "todos" : seleccion,
      enviarCorreo,
    });
    setEnviando(false);
    if (!r.ok) return setMensaje({ ok: false, texto: r.error });

    const d = r.datos;
    const partes = [`${d.enviados} cupón(es) enviados${d.venceEl ? `, vencen el ${d.venceEl}` : ""}`];
    if (d.correos) partes.push(`${d.correos.enviados} correo(s) enviados${d.correos.fallidos ? `, ${d.correos.fallidos} fallaron` : ""}`);
    if (d.yaRecibieron) partes.push(`${d.yaRecibieron} ya tenían uno del último mes`);
    setMensaje({ ok: true, texto: `${partes.join(". ")}.` });
    router.refresh();
  }

  return (
    <form id={FORMULARIO_CUPONES} onSubmit={enviar} className="envio-cupones">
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
      <label className="casilla">
        <input type="radio" checked={modo === "todos"} onChange={() => setModo("todos")} />
        A todos los que no recibieron uno en el último mes ({props.elegibles})
      </label>
      <label className="casilla">
        <input type="radio" checked={modo === "seleccionados"} onChange={() => setModo("seleccionados")} />
        Solo a los seleccionados en la tabla (de esta página)
      </label>
      {props.correoDisponible && (
        <label className="casilla">
          <input type="checkbox" checked={enviarCorreo} onChange={(e) => setEnviarCorreo(e.target.checked)} />
          Avisar también por correo (Brevo gratis: 300 correos al día)
        </label>
      )}
      <button type="submit" disabled={enviando || (modo === "todos" && props.elegibles === 0)}>
        {enviando ? "Enviando…" : "Enviar cupones"}
      </button>
      {mensaje && (
        <p className={mensaje.ok ? "exito" : "error"} role="status">
          {mensaje.texto}
        </p>
      )}
    </form>
  );
}

/** Casilla del encabezado: marca o desmarca a todos los de la página que se pueden elegir. */
export function MarcarPagina() {
  return (
    <input
      type="checkbox"
      aria-label="Seleccionar todos los de esta página"
      onChange={(e) => {
        const casillas = document.querySelectorAll<HTMLInputElement>(
          `input[name="clientId"][form="${FORMULARIO_CUPONES}"]:not(:disabled)`,
        );
        casillas.forEach((c) => (c.checked = e.target.checked));
      }}
    />
  );
}

/** Casilla de una fila. Deshabilitada si el cliente ya recibió un cupón en el último mes. */
export function CasillaCliente(props: { id: number; yaRecibio: boolean }) {
  return (
    <input
      type="checkbox"
      name="clientId"
      value={props.id}
      form={FORMULARIO_CUPONES}
      disabled={props.yaRecibio}
      aria-label={`Seleccionar cliente ${props.id}`}
    />
  );
}
