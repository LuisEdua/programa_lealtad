/**
 * Next.js llama a `register` una vez cada vez que arranca una instancia del servidor,
 * antes de atender peticiones. Aquí se crea el administrador inicial si hace falta
 * (ver src/modules/permisos/admin-inicial.ts). Normalmente ya lo creó el deploy; esto
 * cubre el caso en que no pudo (por ejemplo, si Brevo falló en ese momento).
 */
export async function register() {
  // Solo en el runtime de Node: la base de datos y bcrypt no corren en Edge.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Sin las variables no hay nada que hacer: ni siquiera se carga el módulo ni se toca la base.
  if (!process.env.ADMIN_INICIAL_EMAIL && !process.env.ADMIN_INICIAL_NOMBRE) return;

  const { asegurarAdminInicial } = await import("@/modules/permisos/admin-inicial");
  const { getDb } = await import("@/db");
  try {
    await asegurarAdminInicial(getDb());
  } catch (error) {
    // Un problema aquí (por ejemplo, la base caída) no debe impedir que la app arranque.
    const { errorParaLog } = await import("@/lib/error-seguro");
    console.error("Admin inicial: falló la revisión:", errorParaLog(error));
  }
}
