import { DESCRIPCION_PERMISOS, PERMISOS, TODOS_LOS_PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarRoles } from "@/modules/permisos/roles";
import { GestionRoles } from "./gestion";

export default async function PaginaRoles() {
  await requerirPermiso(PERMISOS.GESTIONAR_ROLES);
  const roles = await listarRoles();

  return (
    <>
      <h1>Roles y permisos</h1>
      <p>Los permisos son una lista fija. Aquí decides cuáles tiene cada rol.</p>
      <GestionRoles
        roles={roles}
        catalogo={TODOS_LOS_PERMISOS.map((p) => ({ codigo: p, descripcion: DESCRIPCION_PERMISOS[p] }))}
      />
    </>
  );
}
