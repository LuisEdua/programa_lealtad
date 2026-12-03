"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";
import { ClientesActualizados, type PaginaClientes } from "./clientes-actualizados";

type Resultado = { id: number; status: string; requests: number; duracionMs: number; clientes: PaginaClientes };

export function BotonSincronizar() {
  const router = useRouter();
  const [enCurso, setEnCurso] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [clientes, setClientes] = useState<PaginaClientes | null>(null);

  async function sincronizar() {
    setEnCurso(true);
    setMensaje(null);
    setClientes(null);
    const r = await llamarApi<Resultado>("/api/panel/sync", "POST");
    setEnCurso(false);
    if (r.ok) {
      setMensaje({
        tipo: "exito",
        texto: `Corrida #${r.datos.id} terminada: ${r.datos.requests} requests en ${Math.round(r.datos.duracionMs / 1000)} s.`,
      });
      setClientes(r.datos.clientes);
    } else {
      setMensaje({ tipo: "error", texto: r.error });
    }
    router.refresh();
  }

  return (
    <>
      <div className="fila-formulario">
        <button type="button" onClick={sincronizar} disabled={enCurso}>
          {enCurso ? "Sincronizando... (puede tardar 1 a 2 minutos)" : "Sincronizar ahora"}
        </button>
        {mensaje && (
          <p className={mensaje.tipo} role="status">
            {mensaje.texto}
          </p>
        )}
      </div>
      {clientes && <ClientesActualizados inicial={clientes} />}
    </>
  );
}
