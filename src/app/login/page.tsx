import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/modules/permisos/usuario-actual";
import { FormularioLogin } from "./formulario";

export default async function PaginaLogin() {
  // Si ya tiene sesión, no tiene caso mostrar el login.
  if (await obtenerUsuarioActual()) redirect("/panel");

  return (
    <main className="contenedor angosto">
      <h1>Panel interno</h1>
      <p>Inicia sesión con tu correo y contraseña.</p>
      <FormularioLogin />
    </main>
  );
}
