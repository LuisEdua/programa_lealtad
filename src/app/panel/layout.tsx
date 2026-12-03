import { redirect } from "next/navigation";
import { Menu } from "@/components/menu";
import { PERMISOS, type Permiso } from "@/modules/permisos/catalogo";
import { obtenerUsuarioActual } from "@/modules/permisos/usuario-actual";
import { BotonSalir } from "./boton-salir";

// Opciones del menú. Cada una aparece solo si el usuario tiene su permiso.
// Ocultar el enlace es comodidad: la página y su API vuelven a revisar el permiso.
const MENU: { href: string; texto: string; icono: string; permiso: Permiso | null }[] = [
  { href: "/panel", texto: "Inicio", icono: "◉", permiso: null },
  { href: "/panel/clientes", texto: "Clientes", icono: "☺", permiso: PERMISOS.BUSCAR_CLIENTE },
  { href: "/panel/riesgo", texto: "En riesgo", icono: "⚠", permiso: PERMISOS.VER_LISTAS },
  { href: "/panel/cumpleanos", texto: "Cumpleaños", icono: "✦", permiso: PERMISOS.VER_LISTAS },
  { href: "/panel/recompensas", texto: "Recompensas", icono: "★", permiso: PERMISOS.GESTIONAR_CATALOGO },
  { href: "/panel/canjes", texto: "Canjes", icono: "⇄", permiso: PERMISOS.GESTIONAR_CANJES },
  { href: "/panel/usuarios", texto: "Usuarios", icono: "◎", permiso: PERMISOS.GESTIONAR_USUARIOS },
  { href: "/panel/roles", texto: "Roles", icono: "▣", permiso: PERMISOS.GESTIONAR_ROLES },
  { href: "/panel/tokens", texto: "Tokens de API", icono: "⚿", permiso: PERMISOS.GESTIONAR_TOKENS },
  { href: "/panel/sincronizacion", texto: "Sincronización", icono: "↻", permiso: PERMISOS.EJECUTAR_SINCRONIZACION },
];

// Marco de todas las páginas del panel. Nada del panel se ve sin sesión.
// Ojo: cada página vuelve a llamar a su guarda (requerirUsuario / requerirPermiso);
// el layout no basta como única protección.
export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) redirect("/login");

  const opciones = usuario.mustChangePassword
    ? [] // con cambio de contraseña pendiente no se navega a ningún lado
    : MENU.filter((o) => o.permiso === null || usuario.permisos.has(o.permiso)).map(({ href, texto, icono }) => ({
        href,
        texto,
        icono,
      }));

  return (
    <div className="app">
      <aside className="lateral">
        <div className="marca">
          <span className="logo" aria-hidden>
            ★
          </span>
          <span>
            Programa de lealtad
            <small>Panel interno</small>
          </span>
        </div>
        <Menu opciones={opciones} raiz="/panel" />
        <div className="usuario">
          <span className="avatar" aria-hidden>
            {usuario.name.trim().charAt(0).toUpperCase()}
          </span>
          <span>
            {usuario.name}
            <small>{usuario.roleName}</small>
          </span>
          <BotonSalir />
        </div>
      </aside>
      <main className="contenido">{children}</main>
    </div>
  );
}
