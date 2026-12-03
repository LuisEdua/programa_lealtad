import { describe, expect, it } from "vitest";
import { aCsv, celdaCsv } from "./csv";

describe("CSV", () => {
  it("textos entre comillas y comillas duplicadas", () => {
    expect(celdaCsv('Ana "La Jefa"')).toBe('"Ana ""La Jefa"""');
    expect(celdaCsv("Pérez, Juan")).toBe('"Pérez, Juan"');
    expect(celdaCsv("línea 1\nlínea 2")).toBe('"línea 1\nlínea 2"');
  });

  it("números, booleanos y null", () => {
    expect(celdaCsv(-1500)).toBe("-1500");
    expect(celdaCsv(true)).toBe("true");
    expect(celdaCsv(null)).toBe("");
  });

  it.each(["=1+1", "+52 55 1234", "-x", "@SUM(A1)", "\tabc"])("neutraliza fórmula: %j", (texto) => {
    expect(celdaCsv(texto)).toBe(`"'${texto}"`);
  });

  it("arma el archivo con CRLF", () => {
    expect(aCsv(["id", "nombre"], [[1, "Ana"], [2, null]])).toBe('"id","nombre"\r\n1,"Ana"\r\n2,\r\n');
  });
});
