import { redirect } from "next/navigation";
import { obtenerUsuarioActual } from "@/modules/permisos/usuario-actual";
import { FormularioLogin } from "./formulario";

export default async function PaginaLogin() {
  // Si ya tiene sesión, no tiene caso mostrar el login.
  if (await obtenerUsuarioActual()) redirect("/panel");

  return (
    <main className="pantalla-login">
      <div className="tarjeta angosto">
        <div className="marca">
          <span className="logo" aria-hidden>
            ★
          </span>
          <span>
            Programa de lealtad
            <small>Panel interno</small>
          </span>
        </div>
        <h1>Inicia sesión</h1>
        <p className="sutil">Entra con tu correo y contraseña del equipo.</p>
        <FormularioLogin />
      </div>
    </main>
  );
}
