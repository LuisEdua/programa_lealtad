/**
 * Catálogo fijo de permisos y roles iniciales (sección 3 del PDF).
 *
 * Los permisos son una lista fija definida en código: el administrador puede
 * crear roles y elegir cuáles de estos permisos tiene cada uno, pero no puede
 * inventar permisos nuevos. El seed (src/db/seed.ts) copia esta lista a la base.
 *
 * Este archivo no importa nada, para que el seed lo pueda usar directamente con Node.
 */

export const PERMISOS = {
  VER_RESUMEN: "ver_resumen",
  BUSCAR_CLIENTE: "buscar_cliente",
  VER_MONTOS: "ver_montos",
  VER_LISTAS: "ver_listas",
  EXPORTAR_CSV: "exportar_csv",
  GESTIONAR_CATALOGO: "gestionar_catalogo",
  GESTIONAR_CANJES: "gestionar_canjes",
  ENVIAR_CUPONES: "enviar_cupones",
  GESTIONAR_ACCESO_PORTAL: "gestionar_acceso_portal",
  EJECUTAR_SINCRONIZACION: "ejecutar_sincronizacion",
  GESTIONAR_USUARIOS: "gestionar_usuarios",
  GESTIONAR_ROLES: "gestionar_roles",
  GESTIONAR_TOKENS: "gestionar_tokens",
} as const;

/** Unión de todos los códigos: "ver_resumen" | "buscar_cliente" | ... */
export type Permiso = (typeof PERMISOS)[keyof typeof PERMISOS];

/** Texto que se muestra en pantalla para cada permiso. */
export const DESCRIPCION_PERMISOS: Record<Permiso, string> = {
  ver_resumen: "Ver resumen del panel",
  buscar_cliente: "Buscar cliente y ver puntos, nivel e historial",
  ver_montos: "Ver montos (gasto en MXN, pedidos y pagos)",
  ver_listas: "Ver listas de riesgo y cumpleaños",
  exportar_csv: "Exportar reportes (CSV)",
  gestionar_catalogo: "Gestionar catálogo de recompensas",
  gestionar_canjes: "Gestionar canjes (entregar, aplicar cupón, cancelar)",
  enviar_cupones: "Enviar cupones de regalo a clientes en riesgo o de cumpleaños",
  gestionar_acceso_portal: "Generar o restablecer acceso al portal de un cliente",
  ejecutar_sincronizacion: "Ejecutar sincronización",
  gestionar_usuarios: "Gestionar usuarios",
  gestionar_roles: "Gestionar roles y permisos",
  gestionar_tokens: "Gestionar tokens de API",
};

export const TODOS_LOS_PERMISOS: Permiso[] = Object.values(PERMISOS);

// Permisos que el Gerente NO tiene (tabla de la sección 3).
const SOLO_ADMINISTRADOR: Permiso[] = [
  PERMISOS.EJECUTAR_SINCRONIZACION,
  PERMISOS.GESTIONAR_USUARIOS,
  PERMISOS.GESTIONAR_ROLES,
  PERMISOS.GESTIONAR_TOKENS,
];

export const ROL_ADMINISTRADOR = "Administrador";

export type RolInicial = {
  nombre: string;
  descripcion: string;
  permisos: Permiso[];
};

/** Roles que deben existir desde el inicio, con sus permisos por defecto. */
export const ROLES_INICIALES: RolInicial[] = [
  {
    nombre: ROL_ADMINISTRADOR,
    descripcion: "Acceso total al sistema",
    permisos: TODOS_LOS_PERMISOS,
  },
  {
    nombre: "Gerente",
    descripcion: "Todo excepto sincronización, usuarios, roles y tokens de API",
    permisos: TODOS_LOS_PERMISOS.filter((p) => !SOLO_ADMINISTRADOR.includes(p)),
  },
  {
    nombre: "Atención a clientes",
    descripcion: "Consulta de clientes, listas, canjes y acceso al portal",
    permisos: [
      PERMISOS.VER_RESUMEN,
      PERMISOS.BUSCAR_CLIENTE,
      PERMISOS.VER_LISTAS,
      PERMISOS.GESTIONAR_CANJES,
      PERMISOS.GESTIONAR_ACCESO_PORTAL,
    ],
  },
];
