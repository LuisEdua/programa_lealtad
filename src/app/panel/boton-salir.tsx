"use client";

import { useRouter } from "next/navigation";

// Lo usan el panel y el portal; cambia la API y a dónde ir después.
export function BotonSalir({ api = "/api/auth/logout", destino = "/login" }: { api?: string; destino?: string }) {
  const router = useRouter();

  async function salir() {
    await fetch(api, { method: "POST" });
    router.replace(destino);
    router.refresh();
  }

  return (
    <button type="button" onClick={salir} className="secundario">
      Cerrar sesión
    </button>
  );
}
