import { describe, expect, it } from "vitest";
import { planearRegalos } from "./regalos";

// Códigos predecibles para poder comparar.
const contador = () => {
  let n = 0;
  return () => `LEAL-AAAA-000${++n}`;
};

describe("planearRegalos (fase 12)", () => {
  it("un cupón por cliente, con la vigencia de la recompensa", () => {
    const plan = planearRegalos({
      clientIds: [5, 9],
      yaTienen: new Set(),
      hoy: "2026-12-03",
      diasVigencia: 30,
      generarCodigo: contador(),
    });
    expect(plan).toEqual([
      { clientId: 5, codigo: "LEAL-AAAA-0001", venceEl: "2027-01-02" },
      { clientId: 9, codigo: "LEAL-AAAA-0002", venceEl: "2027-01-02" },
    ]);
  });

  it("omite a quien ya tiene un cupón vigente de esta lista (oprimir dos veces no regala dos)", () => {
    const plan = planearRegalos({ clientIds: [5, 9], yaTienen: new Set([5]), hoy: "2026-12-03", diasVigencia: 7 });
    expect(plan.map((c) => c.clientId)).toEqual([9]);
  });

  it("un id repetido en la lista recibe un solo cupón", () => {
    const plan = planearRegalos({ clientIds: [5, 5, 5], yaTienen: new Set(), hoy: "2026-12-03", diasVigencia: 7 });
    expect(plan).toHaveLength(1);
  });

  it("los códigos tienen el formato del PDF y son distintos", () => {
    const plan = planearRegalos({
      clientIds: Array.from({ length: 300 }, (_, i) => i + 1),
      yaTienen: new Set(),
      hoy: "2026-12-03",
      diasVigencia: 7,
    });
    for (const c of plan) expect(c.codigo).toMatch(/^LEAL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(new Set(plan.map((c) => c.codigo)).size).toBe(300);
  });

  it("lista vacía → nada que enviar", () => {
    expect(planearRegalos({ clientIds: [], yaTienen: new Set(), hoy: "2026-12-03", diasVigencia: 7 })).toEqual([]);
  });
});
