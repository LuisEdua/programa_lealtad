"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SecretoUnaVez } from "@/components/secreto-una-vez";
import { llamarApi } from "@/lib/cliente-api";

type Usuario = {
  id: number;
  email: string;
  name: string;
  roleId: number;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
};
type Rol = { id: number; name: string };
// Respuesta al crear o restablecer: si el correo salió, la contraseña NO viene (ya la tiene el usuario).
type Entrega = { correoEnviado: true } | { correoEnviado: false; contrasenaTemporal: string; motivoCorreo?: string };

export function GestionUsuarios(props: {
  usuarios: Usuario[];
  roles: Rol[];
  idActual: number;
  correoDisponible: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ clase: "exito" | "aviso"; texto: string } | null>(null);
  const [secreto, setSecreto] = useState<{ titulo: string; valor: string } | null>(null);

  // Ejecuta una llamada a la API, muestra el error si lo hay y recarga los datos.
  async function ejecutar<T>(llamada: Promise<{ ok: true; datos: T } | { ok: false; error: string }>) {
    setError(null);
    const r = await llamada;
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    router.refresh();
    return r.datos;
  }

  async function crear(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensaje(null);
    const formulario = evento.currentTarget;
    const form = new FormData(formulario);
    const datos = await ejecutar(
      llamarApi<Entrega>("/api/panel/usuarios", "POST", {
        email: form.get("email"),
        name: form.get("name"),
        roleId: Number(form.get("roleId")),
      }),
    );
    if (!datos) return;
    formulario.reset();
    mostrarEntrega(datos, String(form.get("email")), "Usuario creado.");
  }

  // Si el correo salió, solo se avisa; si no, la contraseña se muestra una vez (con el motivo, si falló).
  function mostrarEntrega(datos: Entrega, correo: string, hecho: string) {
    if (datos.correoEnviado) {
      setMensaje({ clase: "exito", texto: `${hecho} La contraseña temporal se envió a ${correo}.` });
      return;
    }
    if (datos.motivoCorreo) {
      setMensaje({
        clase: "aviso",
        texto: `${hecho} No se pudo enviar el correo (${datos.motivoCorreo}). Entrégale la contraseña tú.`,
      });
    }
    setSecreto({ titulo: `Contraseña temporal de ${correo}`, valor: datos.contrasenaTemporal });
  }

  async function restablecer(u: Usuario) {
    const aviso = props.correoDisponible ? " Se enviará a su correo." : "";
    if (!confirm(`¿Generar una nueva contraseña temporal para ${u.email}? La actual dejará de servir.${aviso}`)) return;
    setMensaje(null);
    const datos = await ejecutar(llamarApi<Entrega>(`/api/panel/usuarios/${u.id}/restablecer`, "POST"));
    if (datos) mostrarEntrega(datos, u.email, "Contraseña restablecida.");
  }

  return (
    <>
      {secreto && <SecretoUnaVez {...secreto} alCerrar={() => setSecreto(null)} />}
      {error && <p className="error" role="alert">{error}</p>}
      {mensaje && (
        <p className={mensaje.clase} role="status">
          {mensaje.texto}
        </p>
      )}

      <h2>Nuevo usuario</h2>
      <p className="sutil">
        {props.correoDisponible
          ? "La contraseña temporal (al crear o restablecer) se enviará al correo del usuario."
          : "El envío de correos no está configurado: la contraseña temporal se mostrará aquí una sola vez."}
      </p>
      <form onSubmit={crear} className="fila-formulario">
        <input name="name" placeholder="Nombre" required />
        <input name="email" type="email" placeholder="Correo" required />
        <select name="roleId" required defaultValue="">
          <option value="" disabled>
            Rol...
          </option>
          {props.roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <button type="submit">Crear</button>
      </form>

      <h2>Equipo</h2>
      <table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Correo</th>
            <th>Rol</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {props.usuarios.map((u) => (
            <tr key={u.id} className={u.isActive ? "" : "inactivo"}>
              <td>
                {u.name}
                {u.id === props.idActual && " (tú)"}
              </td>
              <td>{u.email}</td>
              <td>
                <select
                  value={u.roleId}
                  onChange={(e) =>
                    ejecutar(llamarApi(`/api/panel/usuarios/${u.id}`, "PATCH", { roleId: Number(e.target.value) }))
                  }
                >
                  {props.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                {u.isActive ? "Activo" : "Inactivo"}
                {u.isActive && u.mustChangePassword && " · contraseña temporal"}
              </td>
              <td className="acciones">
                <button
                  type="button"
                  className="secundario"
                  onClick={() => ejecutar(llamarApi(`/api/panel/usuarios/${u.id}`, "PATCH", { isActive: !u.isActive }))}
                >
                  {u.isActive ? "Desactivar" : "Activar"}
                </button>
                <button type="button" className="secundario" onClick={() => restablecer(u)}>
                  Restablecer contraseña
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
