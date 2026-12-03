/**
 * Texto de un error apto para los logs.
 *
 * `console.error(error)` imprime el objeto completo, y un error de base de datos trae
 * dentro (en `cause`) la configuración de la conexión: la URL CON la contraseña. Aquí se
 * arma solo con mensajes y la traza, y además:
 * - se tapa la contraseña de cualquier URL de Postgres ("postgresql://usuario:***@host");
 * - se quitan los `params` de una consulta fallida (pueden ser correos, hashes o tokens).
 *
 * Sin imports, para que también lo usen los scripts que Node ejecuta directo.
 */
export function errorParaLog(error: unknown): string {
  const partes: string[] = [];
  let actual: unknown = error;
  // Recorre la cadena de causas (máximo 5 niveles), tomando solo texto.
  for (let nivel = 0; nivel < 5 && actual != null; nivel++) {
    if (actual instanceof Error) {
      partes.push(nivel === 0 && actual.stack ? actual.stack : `${actual.name}: ${actual.message}`);
      actual = actual.cause;
    } else if (typeof actual === "object" && "message" in actual) {
      partes.push(String((actual as { message: unknown }).message));
      break;
    } else {
      partes.push(typeof actual === "string" ? actual : "error sin mensaje");
      break;
    }
  }
  return limpiar(partes.join("\n  causa: "));
}

function limpiar(texto: string): string {
  return texto
    .replace(/(postgres(?:ql)?:\/\/[^:@\s/]+:)[^@\s]+@/gi, "$1***@")
    .replace(/^params: .*$/gm, "params: [omitidos]");
}
