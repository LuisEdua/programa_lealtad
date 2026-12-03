import { describe, expect, it } from "vitest";
import { formatoCliente, formatoCumpleanos, formatoRiesgo } from "./formato";

describe("formato de la sección 6", () => {
  it("cliente: campos exactos, gasto como número", () => {
    const r = formatoCliente({
      id: 241, name: "Ana", email: "a@ejemplo.com", phone: null, dob: "1990-05-03",
      nivel: "Plata", puntos: 13490, puntosDisponibles: 11990, gasto12m: "184220.35",
      ultimaActividad: "2026-04-18", enRiesgo: false, diasSinActividad: 12, cumpleanos: "2026-05-03",
      movimientos: [
        { fecha: "2026-03-10", tipo: "pago", referencia: "pago:3220", puntos: 5547 },
        { fecha: "2026-03-10", tipo: "reembolso", referencia: "pago:3220", puntos: -5547 },
      ],
    });
    expect(r).toEqual({
      cliente_id: 241,
      puntos: 13490,
      puntos_disponibles: 11990,
      nivel: "Plata",
      gasto_12m: 184220.35,
      en_riesgo: false,
      dias_sin_actividad: 12,
      movimientos: [
        { fecha: "2026-03-10", tipo: "pago", referencia: "pago:3220", puntos: 5547 },
        { fecha: "2026-03-10", tipo: "reembolso", referencia: "pago:3220", puntos: -5547 },
      ],
    });
  });

  it("listas", () => {
    expect(formatoRiesgo([{ id: 192, name: "x", email: "x", ultimaActividad: "2025-12-11", diasSinActividad: 140 }])).toEqual([
      { cliente_id: 192, dias_sin_actividad: 140 },
    ]);
    expect(formatoCumpleanos([{ id: 77, name: "x", email: "x", dob: "1990-05-03", fechaCumpleanos: "2026-05-03" }])).toEqual([
      { cliente_id: 77, fecha_cumpleanos: "2026-05-03" },
    ]);
  });
});
