import { describe, expect, it } from "vitest";
import {
  estadoCupon,
  generarCodigoCupon,
  motivoParaNoCancelar,
  motivoParaNoCanjear,
  venceEl,
  type RecompensaParaCanje,
} from "./reglas-canje";

const recompensa = (cambios: Partial<RecompensaParaCanje> = {}): RecompensaParaCanje => ({
  isActive: true,
  stock: 5,
  minLevel: "Bronce",
  perClientLimit: null,
  pointsRequired: 1000,
  ...cambios,
});
const base = { nivelCliente: "Plata" as const, puntosDisponibles: 1000, canjesPrevios: 0 };

describe("motivoParaNoCanjear", () => {
  it("procede si todo se cumple (puntos exactos alcanzan)", () => {
    expect(motivoParaNoCanjear({ ...base, recompensa: recompensa() })).toBeNull();
  });

  it("stock null = ilimitado", () => {
    expect(motivoParaNoCanjear({ ...base, recompensa: recompensa({ stock: null }) })).toBeNull();
  });

  it.each([
    ["inactiva", { recompensa: recompensa({ isActive: false }) }, "ya no está disponible"],
    ["sin stock", { recompensa: recompensa({ stock: 0 }) }, "agotada"],
    ["nivel bajo", { recompensa: recompensa({ minLevel: "Oro" }) }, "Necesitas nivel Oro"],
    ["límite por cliente", { recompensa: recompensa({ perClientLimit: 1 }), canjesPrevios: 1 }, "límite de 1 canje "],
    ["puntos insuficientes", { recompensa: recompensa(), puntosDisponibles: 999 }, "Te faltan 1 puntos"],
  ])("%s", (_caso, cambios, texto) => {
    expect(motivoParaNoCanjear({ ...base, ...cambios })).toContain(texto);
  });

  it("nivel igual al mínimo sí alcanza", () => {
    expect(motivoParaNoCanjear({ ...base, recompensa: recompensa({ minLevel: "Plata" }) })).toBeNull();
  });

  it("límite no alcanzado todavía", () => {
    expect(motivoParaNoCanjear({ ...base, recompensa: recompensa({ perClientLimit: 2 }), canjesPrevios: 1 })).toBeNull();
  });
});

describe("cupones", () => {
  it("código con formato LEAL-XXXX-XXXX y sin caracteres ambiguos", () => {
    for (let i = 0; i < 200; i++) {
      const codigo = generarCodigoCupon();
      expect(codigo).toMatch(/^LEAL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(codigo.slice(5)).not.toMatch(/[01OIL]/);
    }
  });

  it("vence hoy + vigencia", () => {
    expect(venceEl("2026-12-02", 30)).toBe("2027-01-01");
  });

  it("vale hasta su fecha de vencimiento inclusive", () => {
    expect(estadoCupon("active", "2026-12-02", "2026-12-02")).toBe("active");
    expect(estadoCupon("active", "2026-12-01", "2026-12-02")).toBe("expired");
    expect(estadoCupon("used", "2026-12-01", "2026-12-02")).toBe("used");
  });
});

describe("motivoParaNoCancelar", () => {
  it.each([
    ["pending", null, null],
    ["coupon_issued", "active", null],
    ["delivered", null, "ya se entregó"],
    ["cancelled", null, "ya está cancelado"],
    ["coupon_issued", "used", "ya se usó"],
    ["coupon_issued", "expired", "no devuelve puntos"],
  ] as const)("%s / cupón %s", (status, cupon, texto) => {
    const motivo = motivoParaNoCancelar(status, cupon);
    if (texto === null) expect(motivo).toBeNull();
    else expect(motivo).toContain(texto);
  });
});
