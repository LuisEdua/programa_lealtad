import { redirect } from "next/navigation";
import { FormularioLogin } from "@/app/login/formulario";
import { obtenerClienteActual } from "@/modules/portal/cliente-actual";

export default async function PaginaLoginPortal() {
  if (await obtenerClienteActual()) redirect("/portal");

  return (
    <div className="tarjeta angosto">
      <h1>Portal de clientes</h1>
      <p className="sutil">Entra con tu correo y la contraseña que te dio la tienda.</p>
      <FormularioLogin api="/api/portal/login" destino="/portal" destinoCambio="/portal/cambiar-contrasena" />
    </div>
  );
}
