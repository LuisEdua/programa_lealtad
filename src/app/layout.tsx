import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Programa de lealtad",
  description: "Panel interno y portal de clientes",
};

// Layout raíz: envuelve todas las páginas de la aplicación.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
