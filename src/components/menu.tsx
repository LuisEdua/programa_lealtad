"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type OpcionMenu = { href: string; texto: string; icono: string };

// Menú con la opción actual resaltada. Es de navegador solo porque necesita la ruta actual.
// Qué opciones aparecen lo decide el servidor (según los permisos) antes de mandarlas aquí.
export function Menu({ opciones, raiz }: { opciones: OpcionMenu[]; raiz: string }) {
  const ruta = usePathname();
  const activa = (href: string) => (href === raiz ? ruta === raiz : ruta === href || ruta.startsWith(`${href}/`));

  return (
    <nav className="menu">
      {opciones.map((o) => (
        <Link key={o.href} href={o.href} className={activa(o.href) ? "activa" : undefined} aria-current={activa(o.href) ? "page" : undefined}>
          <span className="icono" aria-hidden>
            {o.icono}
          </span>
          {o.texto}
        </Link>
      ))}
    </nav>
  );
}
