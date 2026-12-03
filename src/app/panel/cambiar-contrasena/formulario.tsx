"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Lo usan el panel y el portal; cambia la API y a dónde ir después.
export function FormularioCambio({
  api = "/api/auth/cambiar-contrasena",
  destino = "/panel",
}: {
  api?: string;
  destino?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    if (form.get("nueva") !== form.get("confirmacion")) {
      setError("La confirmación no coincide");
      return;
    }

    setEnviando(true);
    setError(null);
    const respuesta = await fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actual: form.get("actual"), nueva: form.get("nueva") }),
    });
    const datos = await respuesta.json();
    setEnviando(false);

    if (!respuesta.ok) {
      setError(datos.error ?? "No se pudo cambiar la contraseña");
      return;
    }
    router.replace(destino);
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="formulario">
      <label>
        Contraseña actual
        <input name="actual" type="password" autoComplete="current-password" required />
      </label>
      <label>
        Nueva contraseña
        <input name="nueva" type="password" autoComplete="new-password" required />
      </label>
      <label>
        Confirmar nueva contraseña
        <input name="confirmacion" type="password" autoComplete="new-password" required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" disabled={enviando}>
        {enviando ? "Guardando..." : "Guardar"}
      </button>
    </form>
  );
}
