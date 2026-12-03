"use client";

import { useState } from "react";

/**
 * Muestra un secreto (contraseña temporal o token de API) que el servidor
 * entregó UNA sola vez. Al cerrar este aviso ya no hay forma de volver a verlo.
 */
export function SecretoUnaVez(props: { titulo: string; valor: string; alCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);

  return (
    <div className="secreto" role="status">
      <strong>{props.titulo}</strong>
      <code>{props.valor}</code>
      <p>Cópialo ahora: no se volverá a mostrar.</p>
      <div className="acciones">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(props.valor);
            setCopiado(true);
          }}
        >
          {copiado ? "Copiado" : "Copiar"}
        </button>
        <button type="button" className="secundario" onClick={props.alCerrar}>
          Ya lo guardé
        </button>
      </div>
    </div>
  );
}
