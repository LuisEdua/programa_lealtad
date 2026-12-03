import Link from "next/link";
import { redirect } from "next/navigation";
import { PERMISOS, type Permiso } from "@/modules/permisos/catalogo";
import { obtenerUsuarioActual } from "@/modules/permisos/usuario-actual";
import { BotonSalir } from "./boton-salir";

// Opciones del menú. Cada una aparece solo si el usuario tiene su permiso.
// Ocultar el enlace es comodidad: la página y su API vuelven a revisar el permiso.
const MENU: { href: string; texto: string; permiso: Permiso | null }[] = [
  { href: "/panel", texto: "Inicio", permiso: null },
  { href: "/panel/usuarios", texto: "Usuarios", permiso: PERMISOS.GESTIONAR_USUARIOS },
  { href: "/panel/roles", texto: "Roles", permiso: PERMISOS.GESTIONAR_ROLES },
  { href: "/panel/tokens", texto: "Tokens de API", permiso: PERMISOS.GESTIONAR_TOKENS },
  { href: "/panel/sincronizacion", texto: "Sincronización", permiso: PERMISOS.EJECUTAR_SINCRONIZACION },
];

// Marco de todas las páginas del panel. Nada del panel se ve sin sesión.
// Ojo: cada página vuelve a llamar a su guarda (requerirUsuario / requerirPermiso);
// el layout no basta como única protección.
export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) redirect("/login");

  const opciones = usuario.mustChangePassword
    ? [] // con cambio de contraseña pendiente no se navega a ningún lado
    : MENU.filter((o) => o.permiso === null || usuario.permisos.has(o.permiso));

  return (
    <>
      <header className="barra">
        <strong>Programa de lealtad</strong>
        <nav className="menu">
          {opciones.map((o) => (
            <Link key={o.href} href={o.href}>
              {o.texto}
            </Link>
          ))}
        </nav>
        <span>
          {usuario.name} · {usuario.roleName}
        </span>
        <BotonSalir />
      </header>
      <main className="contenedor">{children}</main>
    </>
  );
}
