import type { NextConfig } from "next";

// Configuración mínima. Se agregan opciones solo cuando una fase las necesite.
const nextConfig: NextConfig = {
  // No anunciar el framework en los headers de respuesta.
  poweredByHeader: false,
  experimental: {
    // Habilita forbidden() de next/navigation: una página sin permiso
    // responde 403 y muestra src/app/forbidden.tsx.
    authInterrupts: true,
  },
};

export default nextConfig;
