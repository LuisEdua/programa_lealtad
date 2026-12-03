/**
 * Dirección pública de la app, para los enlaces de los correos ("Entrar").
 *
 * Sale de la variable APP_URL (por ejemplo https://mi-app.vercel.app). Sin ella, o si no
 * tiene forma de dirección, se usa http://localhost:3000, que solo sirve en desarrollo.
 * Sin imports, para que también la pueda usar el script crear-admin (Node directo).
 */
const POR_DEFECTO = "http://localhost:3000";
// Solo esquema + dominio (y puerto opcional): sin ruta, consulta ni espacios.
const FORMATO = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i;

export function urlDeLaApp(): string {
  const valor = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (!valor) return POR_DEFECTO;
  if (!FORMATO.test(valor)) {
    console.error("APP_URL no es una dirección válida (ej. https://mi-app.vercel.app); se usa " + POR_DEFECTO);
    return POR_DEFECTO;
  }
  return valor;
}
