import { describe, expect, it } from "vitest";
import { fechaDeCalendario, fechaLocalMexico, parsearFechaUtc } from "./fechas";

const local = (texto: string) => fechaLocalMexico(parsearFechaUtc(texto)!);

describe("fechaLocalMexico (UTC−6 fijo)", () => {
  it("1 de mayo antes de las 06:00 UTC sigue siendo 30 de abril en México", () => {
    expect(local("2026-05-01T05:28:14+00:00")).toBe("2026-04-30");
    expect(local("2026-05-01T05:59:59Z")).toBe("2026-04-30");
  });

  it("desde las 06:00 UTC ya es 1 de mayo", () => {
    expect(local("2026-05-01T06:00:00Z")).toBe("2026-05-01");
  });

  it("no aplica horario de verano (junio también es UTC−6)", () => {
    expect(local("2025-06-15T05:30:00Z")).toBe("2025-06-14");
  });

  it("respeta otras zonas si la fuente las manda", () => {
    expect(local("2026-04-30T23:00:00-06:00")).toBe("2026-04-30");
  });

  it("sin zona horaria se asume UTC", () => {
    expect(local("2026-05-01T05:00:00")).toBe("2026-04-30");
  });
});

describe("parsearFechaUtc", () => {
  it.each([null, 123, "", "ayer", "2026-13-01T00:00:00Z", "2026/05/01 10:00"])("rechaza %s", (valor) => {
    expect(parsearFechaUtc(valor)).toBeNull();
  });
});

describe("fechaDeCalendario (dob)", () => {
  it("toma los primeros 10 caracteres sin convertir zona", () => {
    expect(fechaDeCalendario("1980-06-06T00:00:00.000000Z")).toBe("1980-06-06");
    // Aunque la hora en UTC−6 sería el día anterior, el dob no se convierte.
    expect(fechaDeCalendario("1980-06-06T02:00:00Z")).toBe("1980-06-06");
  });

  it("acepta el 29 de febrero de un año bisiesto", () => {
    expect(fechaDeCalendario("2000-02-29")).toBe("2000-02-29");
  });

  it("rechaza fechas imposibles o vacías", () => {
    expect(fechaDeCalendario("2001-02-29")).toBeNull();
    expect(fechaDeCalendario("06/06/1980")).toBeNull();
    expect(fechaDeCalendario(null)).toBeNull();
  });
});
