import { describe, expect, it } from "vitest";
import { centavosATexto, textoACentavos } from "./recalcular";

describe("conversión de montos guardados", () => {
  it.each([
    ["0.00", 0],
    ["0.10", 10],
    ["123.45", 12345],
    ["184220.35", 18422035],
  ])("%s ↔ %d centavos", (texto, centavos) => {
    expect(textoACentavos(texto)).toBe(centavos);
  });

  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [12345, "123.45"],
    [18422035, "184220.35"],
  ])("%d centavos → %s", (centavos, texto) => {
    expect(centavosATexto(centavos)).toBe(texto);
  });
});
