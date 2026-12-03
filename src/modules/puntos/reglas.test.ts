import { describe, expect, it } from "vitest";
import {
  calcularLealtad,
  cumpleanosEnVentana,
  cumpleanosProximo,
  diasEntre,
  evaluarRiesgo,
  faltaParaSiguienteNivel,
  nivelPorGasto,
  puntosPorMonto,
  sumarDias,
  sumarUnMes,
  type PagoGuardado,
  type PedidoGuardado,
} from "./reglas";

// Ayudantes para escribir casos cortos. Montos en pesos → centavos.
const pago = (id: number, status: string, mxn: number | null, fecha: string): PagoGuardado => ({
  id,
  status,
  mxnCentavos: mxn === null ? null : Math.round(mxn * 100),
  fecha,
});
const pedido = (id: number, status: string, paymentStatus: string, fecha: string): PedidoGuardado => ({
  id,
  status,
  paymentStatus,
  fecha,
});

describe("fechas", () => {
  it("sumarDias cruza meses y años", () => {
    expect(sumarDias("2026-04-30", 1)).toBe("2026-05-01");
    expect(sumarDias("2026-04-30", -365)).toBe("2025-04-30");
    expect(sumarDias("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("diasEntre", () => {
    expect(diasEntre("2026-01-30", "2026-04-30")).toBe(90);
    expect(diasEntre("2026-04-30", "2026-04-30")).toBe(0);
  });
});

describe("puntos por pago", () => {
  it("floor(mxn / 10)", () => {
    expect(puntosPorMonto(5_547_99)).toBe(554); // $5,547.99 → 554
    expect(puntosPorMonto(10_00)).toBe(1); // $10.00 → 1
    expect(puntosPorMonto(9_99)).toBe(0); // $9.99 → 0
  });

  it("succeeded da puntos; failed, disputed y otros no", () => {
    const r = calcularLealtad(
      [
        pago(1, "succeeded", 1000, "2026-03-01"),
        pago(2, "failed", 1000, "2026-03-01"),
        pago(3, "disputed", 1000, "2026-03-01"),
        pago(4, "pending", 1000, "2026-03-01"),
      ],
      [],
    );
    expect(r.movimientos).toEqual([{ tipo: "pago", referencia: "pago:1", fecha: "2026-03-01", puntos: 100 }]);
    expect(r.puntos).toBe(100);
  });

  it("refunded: gana sus puntos y después un reembolso igual (neto 0)", () => {
    const r = calcularLealtad([pago(3220, "refunded", 55_470.5, "2026-03-10")], []);
    expect(r.movimientos).toEqual([
      { tipo: "pago", referencia: "pago:3220", fecha: "2026-03-10", puntos: 5547 },
      { tipo: "reembolso", referencia: "pago:3220", fecha: "2026-03-10", puntos: -5547 },
    ]);
    expect(r.puntos).toBe(0);
    // Un reembolsado no es gasto ni actividad.
    expect(r.gasto12mCentavos).toBe(0);
    expect(r.ultimaActividad).toBeNull();
  });

  it("un pago de menos de $10 no genera movimiento (no existen movimientos de 0)", () => {
    const r = calcularLealtad([pago(1, "succeeded", 9.99, "2026-03-01"), pago(2, "refunded", 5, "2026-03-01")], []);
    expect(r.movimientos).toEqual([]);
    // Pero sí cuenta como gasto y actividad.
    expect(r.gasto12mCentavos).toBe(9_99);
    expect(r.ultimaActividad).toBe("2026-03-01");
  });

  it("moneda no soportada: el pago se ignora por completo", () => {
    const r = calcularLealtad([pago(1, "succeeded", null, "2026-03-01")], []);
    expect(r).toMatchObject({ puntos: 0, gasto12mCentavos: 0, ultimaActividad: null, tienePagoExitoso: false });
  });
});

describe("bono por pedido", () => {
  it("+250 solo si delivered y paid", () => {
    const r = calcularLealtad(
      [],
      [
        pedido(1, "delivered", "paid", "2026-04-02"),
        pedido(2, "delivered", "pending", "2026-04-02"),
        pedido(3, "shipped", "paid", "2026-04-02"),
        pedido(4, "cancelled", "paid", "2026-04-02"),
      ],
    );
    expect(r.movimientos).toEqual([
      { tipo: "bono_orden_entregada", referencia: "orden:1", fecha: "2026-04-02", puntos: 250 },
    ]);
  });
});

describe("fecha de corte", () => {
  it("cuenta el 30 de abril e ignora el 1 de mayo", () => {
    const r = calcularLealtad(
      [pago(1, "succeeded", 100, "2026-04-30"), pago(2, "succeeded", 100, "2026-05-01")],
      [pedido(1, "delivered", "paid", "2026-04-30"), pedido(2, "delivered", "paid", "2026-05-01")],
    );
    expect(r.movimientos.map((m) => m.referencia)).toEqual(["orden:1", "pago:1"]);
    expect(r.ultimaActividad).toBe("2026-04-30");
  });
});

describe("gasto 12 meses y nivel", () => {
  it("cuenta fecha > 2025-04-30 y ≤ 2026-04-30", () => {
    const r = calcularLealtad(
      [
        pago(1, "succeeded", 100, "2025-04-30"), // justo en el límite: fuera
        pago(2, "succeeded", 200, "2025-05-01"), // dentro
        pago(3, "succeeded", 400, "2026-04-30"), // dentro
        pago(4, "refunded", 800, "2026-01-01"), // no es succeeded
      ],
      [],
    );
    expect(r.gasto12mCentavos).toBe(600_00);
    // Los puntos sí cuentan pagos de cualquier fecha hasta el corte.
    expect(r.puntos).toBe(10 + 20 + 40 + 80 - 80);
  });

  it("suma en centavos sin errores de redondeo", () => {
    const r = calcularLealtad([pago(1, "succeeded", 0.1, "2026-01-01"), pago(2, "succeeded", 0.2, "2026-01-01")], []);
    expect(r.gasto12mCentavos).toBe(30);
  });

  it.each([
    [0, "Bronce"],
    [149_999.99, "Bronce"],
    [150_000, "Plata"],
    [400_000, "Plata"],
    [400_000.01, "Oro"],
  ] as const)("$%d → %s", (pesos, nivel) => {
    expect(nivelPorGasto(Math.round(pesos * 100))).toBe(nivel);
  });
});

describe("actividad y riesgo", () => {
  it("actividad = pago succeeded o pedido no cancelado", () => {
    const r = calcularLealtad(
      [pago(1, "succeeded", 100, "2026-01-01"), pago(2, "failed", 100, "2026-04-01")],
      [pedido(1, "pending", "pending", "2026-02-01"), pedido(2, "cancelled", "failed", "2026-04-20")],
    );
    expect(r.ultimaActividad).toBe("2026-02-01");
    expect(r.tienePagoExitoso).toBe(true);
  });

  it("90 días o más → en riesgo; 89 no", () => {
    expect(evaluarRiesgo("2026-01-30", true)).toEqual({ enRiesgo: true, diasSinActividad: 90 });
    expect(evaluarRiesgo("2026-01-31", true)).toEqual({ enRiesgo: false, diasSinActividad: 89 });
  });

  it("sin pagos succeeded no está en riesgo, aunque tenga días sin actividad", () => {
    expect(evaluarRiesgo("2025-01-01", false)).toEqual({ enRiesgo: false, diasSinActividad: 484 });
  });

  it("sin actividad: días null y no está en riesgo", () => {
    expect(evaluarRiesgo(null, false)).toEqual({ enRiesgo: false, diasSinActividad: null });
  });
});

describe("cumpleaños próximos", () => {
  it.each([
    ["1980-04-30", "2026-04-30"],
    ["1995-05-03", "2026-05-03"],
    ["2001-05-07", "2026-05-07"],
    ["1980-04-29", null],
    ["1980-05-08", null],
    ["1992-02-29", null], // 29 de febrero: fuera de la ventana
    [null, null],
  ])("dob %s → %s", (dob, esperado) => {
    expect(cumpleanosProximo(dob)).toBe(esperado);
  });

  it("29 de febrero solo coincide si la ventana tiene un 29 de febrero real", () => {
    expect(cumpleanosProximo("1992-02-29", "2028-02-25")).toBe("2028-02-29");
    expect(cumpleanosProximo("1992-02-29", "2027-02-25")).toBeNull();
  });
});

describe("cumpleaños en una ventana cualquiera", () => {
  it("incluye ambos extremos y cruza el fin de año", () => {
    expect(cumpleanosEnVentana("1990-12-02", "2026-12-02", "2027-01-02")).toBe("2026-12-02");
    expect(cumpleanosEnVentana("1990-01-02", "2026-12-02", "2027-01-02")).toBe("2027-01-02");
    expect(cumpleanosEnVentana("1990-01-03", "2026-12-02", "2027-01-02")).toBeNull();
    expect(cumpleanosEnVentana("1990-12-01", "2026-12-02", "2027-01-02")).toBeNull();
  });
});

describe("sumar un mes", () => {
  it.each([
    ["2026-12-02", "2027-01-02"],
    ["2026-04-30", "2026-05-30"],
    ["2027-01-31", "2027-02-28"],
    ["2028-01-31", "2028-02-29"],
    ["2026-03-31", "2026-04-30"],
  ])("%s → %s", (fecha, esperado) => {
    expect(sumarUnMes(fecha)).toBe(esperado);
  });
});

describe("cuánto falta para el siguiente nivel", () => {
  it.each([
    [0, "Plata", 150_000_00],
    [149_999_99, "Plata", 1],
    [150_000_00, "Oro", 250_000_01],
    [400_000_00, "Oro", 1],
    [400_000_01, null, 0],
  ] as const)("%d centavos → %s, faltan %d", (gasto, siguiente, falta) => {
    expect(faltaParaSiguienteNivel(gasto)).toEqual({ siguiente, faltaCentavos: falta });
  });
});
