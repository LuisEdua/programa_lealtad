"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SecretoUnaVez } from "@/components/secreto-una-vez";
import { llamarApi } from "@/lib/cliente-api";

type Token = {
  id: number;
  name: string;
  createdAt: string;
  createdBy: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleString("es-MX") : "—");

export function GestionTokens(props: { tokens: Token[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<string | null>(null);

  async function generar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    setError(null);
    const r = await llamarApi<{ token: string }>("/api/panel/tokens", "POST", {
      name: new FormData(formulario).get("name"),
    });
    if (!r.ok) return setError(r.error);
    formulario.reset();
    setNuevo(r.datos.token);
    router.refresh();
  }

  async function revocar(t: Token) {
    if (!confirm(`¿Revocar el token "${t.name}"? Dejará de funcionar de inmediato.`)) return;
    setError(null);
    const r = await llamarApi(`/api/panel/tokens/${t.id}`, "DELETE");
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <>
      {nuevo && <SecretoUnaVez titulo="Token generado" valor={nuevo} alCerrar={() => setNuevo(null)} />}
      {error && <p className="error" role="alert">{error}</p>}

      <form onSubmit={generar} className="fila-formulario">
        <input name="name" placeholder="Nombre (ej. Evaluador)" required />
        <button type="submit">Generar token</button>
      </form>

      <table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Creado</th>
            <th>Por</th>
            <th>Último uso</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {props.tokens.map((t) => (
            <tr key={t.id} className={t.revokedAt ? "inactivo" : ""}>
              <td>{t.name}</td>
              <td>{fecha(t.createdAt)}</td>
              <td>{t.createdBy}</td>
              <td>{fecha(t.lastUsedAt)}</td>
              <td>{t.revokedAt ? `Revocado ${fecha(t.revokedAt)}` : "Activo"}</td>
              <td>
                {!t.revokedAt && (
                  <button type="button" className="secundario" onClick={() => revocar(t)}>
                    Revocar
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
