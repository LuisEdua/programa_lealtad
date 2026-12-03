import { describe, expect, it } from "vitest";
import { ErrorDeNegocio } from "@/lib/http";
import { crearMeta, desplazamiento, leerPaginacion, listaPaginable, numeroDePagina, paginar } from "./paginacion";

const url = (q: string) => new URL(`http://localhost/api/fidelizacion/riesgo${q}`);
const lista = Array.from({ length: 25 }, (_, i) => i + 1);

describe("leerPaginacion", () => {
  it("sin parámetros → null (lista completa)", () => {
    expect(leerPaginacion(url(""))).toBeNull();
    expect(leerPaginacion(url("?otro=1"))).toBeNull();
  });

  it("valores por defecto cuando falta uno", () => {
    expect(leerPaginacion(url("?page=3"))).toEqual({ page: 3, perPage: 100 });
    expect(leerPaginacion(url("?per_page=10"))).toEqual({ page: 1, perPage: 10 });
    expect(leerPaginacion(url("?page=2&per_page=1000"))).toEqual({ page: 2, perPage: 1000 });
  });

  it.each(["?page=0", "?page=-1", "?page=abc", "?page=1.5", "?page=", "?per_page=0", "?per_page=1001", "?per_page=1e3"])(
    "%s → 400",
    (q) => {
      expect(() => leerPaginacion(url(q))).toThrow(ErrorDeNegocio);
      try {
        leerPaginacion(url(q));
      } catch (e) {
        expect((e as ErrorDeNegocio).status).toBe(400);
      }
    },
  );
});

describe("paginar", () => {
  it("primera, intermedia y última página", () => {
    expect(paginar(lista, { page: 1, perPage: 10 })).toEqual({
      data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      meta: { total: 25, page: 1, per_page: 10, total_pages: 3, has_more: true },
    });
    expect(paginar(lista, { page: 3, perPage: 10 })).toEqual({
      data: [21, 22, 23, 24, 25],
      meta: { total: 25, page: 3, per_page: 10, total_pages: 3, has_more: false },
    });
  });

  it("después de la última página → vacía, sin error", () => {
    expect(paginar(lista, { page: 9, perPage: 10 })).toEqual({
      data: [],
      meta: { total: 25, page: 9, per_page: 10, total_pages: 3, has_more: false },
    });
  });

  it("lista vacía → 0 páginas", () => {
    expect(paginar([], { page: 1, perPage: 10 }).meta).toEqual({
      total: 0, page: 1, per_page: 10, total_pages: 0, has_more: false,
    });
  });

  it("listaPaginable: sin paginación devuelve la misma lista completa", () => {
    expect(listaPaginable(lista, null)).toBe(lista);
    expect(listaPaginable(lista, { page: 2, perPage: 20 })).toEqual({
      data: [21, 22, 23, 24, 25],
      meta: { total: 25, page: 2, per_page: 20, total_pages: 2, has_more: false },
    });
  });
});

describe("ayudantes para SQL y para las páginas del panel", () => {
  it("crearMeta y desplazamiento", () => {
    expect(crearMeta(1000, { page: 4, perPage: 25 })).toEqual({
      total: 1000, page: 4, per_page: 25, total_pages: 40, has_more: true,
    });
    expect(desplazamiento({ page: 4, perPage: 25 })).toBe(75);
  });

  it.each([
    [undefined, 1],
    ["3", 3],
    ["0", 1],
    ["-2", 1],
    ["abc", 1],
    ["2.5", 1],
    [["2", "3"], 1],
  ])("numeroDePagina(%j) → %i", (texto, esperado) => {
    expect(numeroDePagina(texto as string | string[] | undefined)).toBe(esperado);
  });
});
