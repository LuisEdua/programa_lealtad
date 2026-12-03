"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Formulario de login. Manda los datos a /api/auth/login, que pone la cookie de sesión.
export function FormularioLogin() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);

    const form = new FormData(evento.currentTarget);
    const respuesta = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    const datos = await respuesta.json();
    setEnviando(false);

    if (!respuesta.ok) {
      setError(datos.error ?? "No se pudo iniciar sesión");
      return;
    }
    router.replace(datos.debeCambiar ? "/panel/cambiar-contrasena" : "/panel");
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="formulario">
      <label>
        Correo
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Contraseña
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" disabled={enviando}>
        {enviando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
