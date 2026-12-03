import { correoConfigurado } from "@/modules/correo/brevo";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarRoles } from "@/modules/permisos/roles";
import { listarUsuarios } from "@/modules/permisos/usuarios";
import { GestionUsuarios } from "./gestion";

export default async function PaginaUsuarios() {
  const actual = await requerirPermiso(PERMISOS.GESTIONAR_USUARIOS);
  const [usuarios, roles] = await Promise.all([listarUsuarios(), listarRoles()]);

  return (
    <>
      <h1>Usuarios</h1>
      <GestionUsuarios
        usuarios={usuarios}
        roles={roles.map((r) => ({ id: r.id, name: r.name }))}
        idActual={actual.id}
        correoDisponible={correoConfigurado()}
      />
    </>
  );
}
