"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SecretoUnaVez } from "@/components/secreto-una-vez";
import { llamarApi } from "@/lib/cliente-api";

// Si el correo salió, la contraseña NO viene en la respuesta (ya la tiene el cliente).
type Respuesta = { correoEnviado: true } | { correoEnviado: false; contrasenaTemporal: string; motivoCorreo?: string };

// Botón "Generar acceso" / "Restablecer acceso" del portal. Quien lo genera elige si la
// contraseña temporal se manda al correo del cliente o se muestra aquí (una sola vez).
// En la base solo queda su hash.
export function AccesoPortal(props: { clientId: number; email: string; activo: boolean; correoDisponible: boolean }) {
  const router = useRouter();
  const [enviarCorreo, setEnviarCorreo] = useState(false);
  const [temporal, setTemporal] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ clase: "exito" | "aviso"; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function generar() {
    if (props.activo && !confirm("Se generará una contraseña nueva y la anterior dejará de servir. ¿Continuar?")) return;
    setError(null);
    setMensaje(null);
    setEnviando(true);
    const r = await llamarApi<Respuesta>(`/api/panel/clientes/${props.clientId}/acceso`, "POST", {
      enviarCorreo: props.correoDisponible && enviarCorreo,
    });
    setEnviando(false);
    if (!r.ok) return setError(r.error);

    if (r.datos.correoEnviado) {
      setMensaje({ clase: "exito", texto: `La contraseña temporal se envió a ${props.email}.` });
    } else {
      if (r.datos.motivoCorreo) {
        setMensaje({ clase: "aviso", texto: `No se pudo enviar el correo (${r.datos.motivoCorreo}). Entrégasela tú.` });
      }
      setTemporal(r.datos.contrasenaTemporal);
    }
    router.refresh();
  }

  return (
    <div>
      {temporal && (
        <SecretoUnaVez titulo="Contraseña temporal del portal" valor={temporal} alCerrar={() => setTemporal(null)} />
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {mensaje && (
        <p className={mensaje.clase} role="status">
          {mensaje.texto}
        </p>
      )}
      {props.correoDisponible ? (
        <label className="casilla">
          <input type="checkbox" checked={enviarCorreo} onChange={(e) => setEnviarCorreo(e.target.checked)} />
          Enviar la contraseña por correo a {props.email}
        </label>
      ) : (
        <p className="sutil">El envío de correos no está configurado: la contraseña se mostrará aquí.</p>
      )}
      <button type="button" onClick={generar} disabled={enviando}>
        {enviando ? "Generando…" : props.activo ? "Restablecer acceso" : "Generar acceso"}
      </button>
    </div>
  );
}
