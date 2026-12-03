import { PERMISOS } from "@/modules/permisos/catalogo";
import { requerirPermiso } from "@/modules/permisos/guardas";
import { listarCanjes } from "@/modules/recompensas/canje";
import { AplicarCupon, TablaCanjes } from "./gestion";

export default async function PaginaCanjes() {
  const usuario = await requerirPermiso(PERMISOS.GESTIONAR_CANJES);
  const canjes = await listarCanjes({ limite: 200 });
  const verCliente = usuario.permisos.has(PERMISOS.BUSCAR_CLIENTE);

  return (
    <>
      <h1>Canjes</h1>
      <h2>Aplicar cupón</h2>
      <AplicarCupon />
      <h2>Últimos canjes</h2>
      <TablaCanjes
        canjes={canjes.map((c) => ({ ...c, creado: c.creado.toISOString() }))}
        enlazarCliente={verCliente}
      />
    </>
  );
}
