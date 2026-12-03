"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente-api";

type Rol = {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  permisos: string[];
  usuarios: number;
};
type PermisoCatalogo = { codigo: string; descripcion: string };

// Lee nombre, descripción y casillas marcadas de un formulario de rol.
function datosDelFormulario(form: HTMLFormElement) {
  const datos = new FormData(form);
  return {
    name: datos.get("name"),
    description: datos.get("description") || null,
    permisos: datos.getAll("permisos"),
  };
}

export function GestionRoles(props: { roles: Rol[]; catalogo: PermisoCatalogo[] }) {
  const router = useRouter();
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "ok"; texto: string } | null>(null);

  async function guardar(evento: React.FormEvent<HTMLFormElement>, rol: Rol | null) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const r = rol
      ? await llamarApi(`/api/panel/roles/${rol.id}`, "PUT", datosDelFormulario(formulario))
      : await llamarApi("/api/panel/roles", "POST", datosDelFormulario(formulario));
    if (!r.ok) {
      setMensaje({ tipo: "error", texto: r.error });
      return;
    }
    if (!rol) formulario.reset();
    setMensaje({ tipo: "ok", texto: rol ? `Rol "${rol.name}" guardado` : "Rol creado" });
    router.refresh();
  }

  // Un formulario por rol (y uno vacío para crear). `key` con los permisos fuerza
  // a React a redibujar las casillas cuando cambian en el servidor.
  function formulario(rol: Rol | null) {
    return (
      <form
        key={rol ? `${rol.id}-${rol.permisos.join()}` : "nuevo"}
        onSubmit={(e) => guardar(e, rol)}
        className="tarjeta"
      >
        <div className="fila-formulario">
          <input
            name="name"
            defaultValue={rol?.name}
            placeholder="Nombre del rol"
            required
            readOnly={rol?.isSystem}
            title={rol?.isSystem ? "Los roles iniciales no se pueden renombrar" : undefined}
          />
          <input name="description" defaultValue={rol?.description ?? ""} placeholder="Descripción" />
          {rol && <span>{rol.usuarios} usuario(s)</span>}
        </div>
        <div className="casillas">
          {props.catalogo.map((p) => (
            <label key={p.codigo}>
              <input
                type="checkbox"
                name="permisos"
                value={p.codigo}
                defaultChecked={rol?.permisos.includes(p.codigo)}
              />
              {p.descripcion}
            </label>
          ))}
        </div>
        <button type="submit">{rol ? "Guardar cambios" : "Crear rol"}</button>
      </form>
    );
  }

  return (
    <>
      {mensaje && (
        <p className={mensaje.tipo === "error" ? "error" : "exito"} role="alert">
          {mensaje.texto}
        </p>
      )}
      {props.roles.map((rol) => (
        <section key={rol.id}>
          <h2>{rol.name}</h2>
          {formulario(rol)}
        </section>
      ))}
      <section>
        <h2>Nuevo rol</h2>
        {formulario(null)}
      </section>
    </>
  );
}
