import { describe, expect, it } from "vitest";
import { esquemaRecompensa, tipoDeImagen } from "./catalogo";

const comunes = { name: "Taza", pointsRequired: 500, minLevel: "Bronce", perClientLimit: null, isActive: true };

describe("esquemaRecompensa", () => {
  it("producto válido; descripción vacía → null", () => {
    const r = esquemaRecompensa.parse({ type: "product", ...comunes, stock: 10, description: "" });
    expect(r.description).toBeNull();
  });

  it("producto sin stock es inválido", () => {
    expect(esquemaRecompensa.safeParse({ type: "product", ...comunes, stock: null }).success).toBe(false);
  });

  it("descuento con stock ilimitado y compra mínima opcional", () => {
    const r = esquemaRecompensa.safeParse({
      type: "discount", ...comunes, stock: null, discountType: "fixed", discountValue: 150, minPurchase: null, validityDays: 30,
    });
    expect(r.success).toBe(true);
  });

  it.each([
    ["porcentaje > 100", { discountType: "percentage", discountValue: 101 }],
    ["valor 0", { discountType: "fixed", discountValue: 0 }],
    ["vigencia 0", { validityDays: 0 }],
  ])("descuento inválido: %s", (_caso, cambios) => {
    const base = { type: "discount", ...comunes, stock: null, discountType: "percentage", discountValue: 10, minPurchase: null, validityDays: 30 };
    expect(esquemaRecompensa.safeParse({ ...base, ...cambios }).success).toBe(false);
  });

  it.each([
    ["puntos 0", { pointsRequired: 0 }],
    ["nivel inexistente", { minLevel: "Diamante" }],
    ["límite 0", { perClientLimit: 0 }],
    ["nombre vacío", { name: "  " }],
  ])("comunes inválidos: %s", (_caso, cambios) => {
    expect(esquemaRecompensa.safeParse({ type: "product", ...comunes, stock: 1, ...cambios }).success).toBe(false);
  });
});

describe("tipoDeImagen (magic bytes)", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
  it("reconoce JPEG, PNG y WebP", () => {
    expect(tipoDeImagen(bytes(0xff, 0xd8, 0xff, 0xe0))?.extension).toBe("jpg");
    expect(tipoDeImagen(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.extension).toBe("png");
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
    expect(tipoDeImagen(webp)?.extension).toBe("webp");
  });

  it("rechaza lo demás aunque diga ser imagen (HTML, SVG, PDF)", () => {
    const texto = (s: string) => new TextEncoder().encode(s);
    expect(tipoDeImagen(texto("<html><script>"))).toBeNull();
    expect(tipoDeImagen(texto("<svg xmlns="))).toBeNull();
    expect(tipoDeImagen(texto("%PDF-1.7"))).toBeNull();
  });
});
