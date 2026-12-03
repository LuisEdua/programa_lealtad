import { describe, expect, it } from "vitest";
import { planearRegalos } from "./regalos";

// Códigos predecibles para poder comparar.
const contador = () => {
  let n = 0;
  return () => `LEAL-AAAA-000${++n}`;
};
const base = { yaRecibieron: new Set<number>(), hoy: "2026-12-03", diasVigencia: 30 };

describe("planearRegalos (fase 12)", () => {
  it("a todos: un cupón por cliente de la lista, con la vigencia de la recompensa", () => {
    const plan = planearRegalos({ ...base, lista: [5, 9], seleccion: null, generarCodigo: contador() });
    expect(plan).toEqual({
      nuevos: [
        { clientId: 5, codigo: "LEAL-AAAA-0001", venceEl: "2027-01-02" },
        { clientId: 9, codigo: "LEAL-AAAA-0002", venceEl: "2027-01-02" },
      ],
      yaRecibieron: 0,
      fueraDeLista: 0,
    });
  });

  it("excluyente: quien recibió uno en el último mes no recibe otro (a todos o seleccionado)", () => {
    const yaRecibieron = new Set([5]);
    const todos = planearRegalos({ ...base, yaRecibieron, lista: [5, 9], seleccion: null });
    expect(todos.nuevos.map((c) => c.clientId)).toEqual([9]);
    expect(todos.yaRecibieron).toBe(1);

    const elegidos = planearRegalos({ ...base, yaRecibieron, lista: [5, 9], seleccion: [5] });
    expect(elegidos.nuevos).toEqual([]);
    expect(elegidos.yaRecibieron).toBe(1);
  });

  it("seleccionados: solo a ellos, y solo si están en la lista del servidor", () => {
    const plan = planearRegalos({ ...base, lista: [5, 9, 12], seleccion: [9, 777] });
    expect(plan.nuevos.map((c) => c.clientId)).toEqual([9]);
    expect(plan.fueraDeLista).toBe(1); // el 777 no está en la lista: se ignora
  });

  it("un id repetido recibe un solo cupón", () => {
    expect(planearRegalos({ ...base, lista: [5, 5], seleccion: null }).nuevos).toHaveLength(1);
    expect(planearRegalos({ ...base, lista: [5], seleccion: [5, 5, 5] }).nuevos).toHaveLength(1);
  });

  it("los códigos tienen el formato del PDF y son distintos", () => {
    const lista = Array.from({ length: 300 }, (_, i) => i + 1);
    const { nuevos } = planearRegalos({ ...base, lista, seleccion: null });
    for (const c of nuevos) expect(c.codigo).toMatch(/^LEAL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(new Set(nuevos.map((c) => c.codigo)).size).toBe(300);
  });

  it("lista vacía → nada que enviar", () => {
    expect(planearRegalos({ ...base, lista: [], seleccion: null }).nuevos).toEqual([]);
  });
});
