import { MIN_LARGO } from "@/modules/auth/contrasenas";
import { requerirUsuario } from "@/modules/permisos/guardas";
import { FormularioCambio } from "./formulario";

export default async function PaginaCambiarContrasena() {
  // Esta es la única página permitida mientras el cambio está pendiente.
  const usuario = await requerirUsuario({ permitirCambioPendiente: true });

  return (
    <div className="tarjeta angosto">
      <h1>Cambiar contraseña</h1>
      {usuario.mustChangePassword && (
        <p className="aviso">Antes de continuar debes cambiar tu contraseña temporal.</p>
      )}
      <p>
        Mínimo {MIN_LARGO} caracteres, con letras y números. No puede contener tu correo ni tu
        nombre.
      </p>
      <FormularioCambio />
    </div>
  );
}
