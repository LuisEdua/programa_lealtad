import { FormularioCambio } from "@/app/panel/cambiar-contrasena/formulario";
import { MIN_LARGO } from "@/modules/auth/contrasenas";
import { requerirCliente } from "@/modules/portal/guardas";

export default async function PaginaCambiarContrasenaPortal() {
  const cliente = await requerirCliente({ permitirCambioPendiente: true });

  return (
    <div className="tarjeta angosto">
      <h1>Crea tu contraseña</h1>
      {cliente.mustChangePassword && (
        <p className="aviso">Es tu primer ingreso: cambia la contraseña temporal antes de continuar.</p>
      )}
      <p>
        Mínimo {MIN_LARGO} caracteres, con letras y números. No puede contener tu correo, tu nombre ni
        tu fecha de nacimiento.
      </p>
      <FormularioCambio api="/api/portal/cambiar-contrasena" destino="/portal" />
    </div>
  );
}
