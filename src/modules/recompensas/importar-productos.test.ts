import { describe, expect, it } from "vitest";
import { productoARecompensa, puntosPorPrecio } from "./importar-productos";

// Registro tal como llegó de /products el 2026-12-03 (recortado a los campos que importan).
const REAL = {
  id: 1,
  title: "itaque sunt",
  description: "Illo minus provident voluptatem.",
  price: 105.72,
  discount_percentage: 29.49,
  stock: 359,
  thumbnail: "https://picsum.photos/seed/ELE-03189/400/400",
  availability: "in_stock",
  category: { id: 1, name: "Electronics", slug: "electronics" },
};

describe("puntosPorPrecio (fase 12)", () => {
  it("1 punto por cada peso: USD × 18.50, hacia arriba", () => {
    expect(puntosPorPrecio(105.72)).toBe(1956); // 105.72 × 18.50 = 1,955.82 MXN
    expect(puntosPorPrecio(2.29)).toBe(43); // el más barato del catálogo real: 42.37 MXN
    expect(puntosPorPrecio(100)).toBe(1850); // exacto, no sube
  });

  it("precio inválido → null", () => {
    expect(puntosPorPrecio(0)).toBeNull();
    expect(puntosPorPrecio(Number.NaN)).toBeNull();
  });
});

describe("productoARecompensa (fase 12)", () => {
  it("convierte el registro real en un producto inactivo con su stock, foto e id de origen", () => {
    expect(productoARecompensa(REAL)).toEqual({
      type: "product",
      name: "itaque sunt",
      description: "Illo minus provident voluptatem.",
      photoUrl: "https://picsum.photos/seed/ELE-03189/400/400",
      pointsRequired: 1956,
      stock: 359,
      minLevel: "Bronce",
      perClientLimit: null,
      isActive: false,
      sourceProductId: 1,
    });
  });

  it("acepta precio y stock como texto (como pasa con los montos de /orders)", () => {
    expect(productoARecompensa({ ...REAL, price: "105.72", stock: "0" })).toMatchObject({ pointsRequired: 1956, stock: 0 });
  });

  it("una foto que no es https no se usa", () => {
    expect(productoARecompensa({ ...REAL, thumbnail: "javascript:alert(1)" })?.photoUrl).toBeNull();
    expect(productoARecompensa({ ...REAL, thumbnail: "http://picsum.photos/x" })?.photoUrl).toBeNull();
    expect(productoARecompensa({ ...REAL, thumbnail: null })?.photoUrl).toBeNull();
  });

  it("descarta lo que no se puede leer", () => {
    expect(productoARecompensa(null)).toBeNull();
    expect(productoARecompensa({ ...REAL, id: "x" })).toBeNull();
    expect(productoARecompensa({ ...REAL, title: "  " })).toBeNull();
    expect(productoARecompensa({ ...REAL, price: -1 })).toBeNull();
    expect(productoARecompensa({ ...REAL, stock: -3 })).toBeNull();
  });

  it("recorta nombre y descripción a lo que aceptan las columnas", () => {
    const r = productoARecompensa({ ...REAL, title: "a".repeat(300), description: "b".repeat(3000) });
    expect(r?.name).toHaveLength(255);
    expect(r?.description).toHaveLength(2000);
  });
});
