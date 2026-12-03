/**
 * Genera CSV (RFC 4180) para los reportes del panel.
 *
 * - Cada texto va entre comillas y sus comillas internas se duplican: "Ana ""La Jefa"" Ruiz".
 * - Inyección de fórmulas: Excel ejecuta como fórmula una celda que empieza con = + - @.
 *   Un nombre de la fuente como "=HYPERLINK(...)" podría abrir un enlace malicioso, así que a
 *   esos textos se les antepone un apóstrofo ('), que Excel muestra como texto.
 * - Los números van sin comillas (un -1500 de puntos sigue siendo número).
 */
export type Celda = string | number | boolean | null;

const INICIO_PELIGROSO = /^[=+\-@\t\r]/;

export function celdaCsv(valor: Celda): string {
  if (valor === null) return "";
  if (typeof valor === "number" || typeof valor === "boolean") return String(valor);
  const seguro = INICIO_PELIGROSO.test(valor) ? `'${valor}` : valor;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function aCsv(encabezados: string[], filas: Celda[][]): string {
  const lineas = [encabezados.map(celdaCsv), ...filas.map((f) => f.map(celdaCsv))].map((l) => l.join(","));
  return `${lineas.join("\r\n")}\r\n`;
}

/**
 * Respuesta HTTP de descarga. El BOM (﻿) al inicio hace que Excel abra
 * el archivo como UTF-8 y muestre bien los acentos.
 */
export function respuestaCsv(nombreArchivo: string, contenido: string): Response {
  return new Response(`﻿${contenido}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
