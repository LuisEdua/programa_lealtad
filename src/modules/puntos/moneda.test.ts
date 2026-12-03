import { describe, expect, it } from "vitest";
import { convertirAMxn } from "./moneda";

describe("convertirAMxn", () => {
  it.each([
    [100, "USD", 1850],
    [100, "EUR", 2000],
    [100, "GBP", 2350],
    [100, "CAD", 1350],
    [100, "AUD", 1200],
    [2773.98, "EUR", 55479.6],
  ])("%s %s = %s MXN", (monto, moneda, esperado) => {
    expect(convertirAMxn(monto, moneda)).toBe(esperado);
  });

  it("redondea a centavos (10.05 USD = 185.925 → 185.93)", () => {
    expect(convertirAMxn(10.05, "USD")).toBe(185.93);
  });

  it("no arrastra errores de punto flotante (0.1 + 0.2)", () => {
    expect(convertirAMxn(0.1 + 0.2, "EUR")).toBe(6);
  });

  it("acepta minúsculas y espacios en la moneda", () => {
    expect(convertirAMxn(10, " usd ")).toBe(185);
  });

  it.each(["MXN", "JPY", ""])("moneda no soportada (%s) → null", (moneda) => {
    expect(convertirAMxn(100, moneda)).toBeNull();
  });
});
