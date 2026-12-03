import { describe, expect, it } from "vitest";
import { armarListaCumpleanos, armarListaRiesgo, escaparLike, ventanaProximoMes } from "./consultas";

const base = { name: "X", email: "x@ejemplo.com" };

describe("lista de riesgo", () => {
  it("incluye ≥ 90 días con pago succeeded; ordena por días desc y luego id", () => {
    const lista = armarListaRiesgo([
      { id: 1, ...base, lastActivityDate: "2026-01-30", tienePagoExitoso: true }, // 90 → entra
      { id: 2, ...base, lastActivityDate: "2026-01-31", tienePagoExitoso: true }, // 89 → no
      { id: 3, ...base, lastActivityDate: "2025-01-01", tienePagoExitoso: false }, // sin pago → no
      { id: 4, ...base, lastActivityDate: null, tienePagoExitoso: false }, // sin actividad → no
      { id: 5, ...base, lastActivityDate: "2025-12-01", tienePagoExitoso: true }, // 150 → entra
      { id: 0, ...base, lastActivityDate: "2026-01-30", tienePagoExitoso: true }, // 90, id menor
    ]);
    expect(lista.map((f) => [f.id, f.diasSinActividad])).toEqual([
      [5, 150],
      [0, 90],
      [1, 90],
    ]);
  });
});

describe("lista de cumpleaños", () => {
  it("solo la ventana del corte, ordenada por fecha y luego id", () => {
    const lista = armarListaCumpleanos([
      { id: 9, ...base, dob: "1990-05-07" },
      { id: 2, ...base, dob: "1985-04-30" },
      { id: 1, ...base, dob: "2000-05-07" },
      { id: 3, ...base, dob: "1985-05-08" },
      { id: 4, ...base, dob: null },
    ]);
    expect(lista.map((f) => [f.id, f.fechaCumpleanos])).toEqual([
      [2, "2026-04-30"],
      [1, "2026-05-07"],
      [9, "2026-05-07"],
    ]);
  });
});

describe("cumpleaños del próximo mes", () => {
  it("de hoy a la misma fecha del mes siguiente, cruzando el año", () => {
    const ventana = ventanaProximoMes("2026-12-02");
    expect(ventana).toEqual({ desde: "2026-12-02", hasta: "2027-01-02" });
    const lista = armarListaCumpleanos(
      [
        { id: 1, ...base, dob: "1990-01-02" }, // último día → entra
        { id: 2, ...base, dob: "1990-12-02" }, // hoy → entra
        { id: 3, ...base, dob: "1990-12-01" }, // ayer → no
        { id: 4, ...base, dob: "1990-01-03" }, // un día después → no
        { id: 5, ...base, dob: "1990-12-25" },
      ],
      ventana,
    );
    expect(lista.map((f) => [f.id, f.fechaCumpleanos])).toEqual([
      [2, "2026-12-02"],
      [5, "2026-12-25"],
      [1, "2027-01-02"],
    ]);
  });
});

describe("escaparLike", () => {
  it("escapa comodines", () => {
    expect(escaparLike("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });
});
