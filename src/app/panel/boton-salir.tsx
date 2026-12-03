"use client";

import { useRouter } from "next/navigation";

export function BotonSalir() {
  const router = useRouter();

  async function salir() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <button type="button" onClick={salir} className="secundario">
      Cerrar sesión
    </button>
  );
}
