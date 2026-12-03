import { BotonSalir } from "@/app/panel/boton-salir";
import { Menu } from "@/components/menu";
import { obtenerClienteActual } from "@/modules/portal/cliente-actual";

const MENU = [
  { href: "/portal", texto: "Inicio", icono: "◉" },
  { href: "/portal/recompensas", texto: "Recompensas", icono: "★" },
  { href: "/portal/canjes", texto: "Mis canjes", icono: "⇄" },
];

// Marco del portal del cliente. No redirige: el login vive dentro de /portal.
// Cada página llama a su guarda (requerirCliente).
export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  const cliente = await obtenerClienteActual();

  return (
    <div className="portal">
      <header className="barra">
        <div className="marca">
          <span className="logo" aria-hidden>
            ★
          </span>
          <span>Mis puntos</span>
        </div>
        {cliente && (
          <>
            {!cliente.mustChangePassword && <Menu opciones={MENU} raiz="/portal" />}
            <div className="usuario">
              <span className="avatar" aria-hidden>
                {cliente.name.trim().charAt(0).toUpperCase()}
              </span>
              <span>{cliente.name}</span>
              <BotonSalir api="/api/portal/logout" destino="/portal/login" />
            </div>
          </>
        )}
      </header>
      <main className="contenedor">{children}</main>
    </div>
  );
}
