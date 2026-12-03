/**
 * Endpoints de validación: token obligatorio, CORS y OPTIONS. Base de datos simulada.
 *
 * La base falsa solo sabe responder la búsqueda del token: reconoce TOKEN_VALIDO
 * (hashToken se simula para que devuelva el mismo texto y así saber qué token se buscó).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN_VALIDO = "leal_prueba-no-es-un-token-real";
const estado = vi.hoisted(() => ({ ultimoHash: "", actualizaciones: 0 }));

vi.mock("@/modules/auth/tokens", async (original) => ({
  ...(await original<object>()),
  hashToken: (t: string) => {
    estado.ultimoHash = t;
    return t;
  },
}));
vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (estado.ultimoHash === TOKEN_VALIDO ? [{ id: 1 }] : []),
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: async () => {
          estado.actualizaciones++;
        },
      }),
    }),
  }),
}));

const consultas = vi.hoisted(() => ({
  obtenerDetalleCliente: vi.fn(),
  listarEnRiesgo: vi.fn(async () => [
    { id: 192, name: "x", email: "x", ultimaActividad: "2025-12-11", diasSinActividad: 140 },
  ]),
  listarCumpleanos: vi.fn(async () => [
    { id: 77, name: "x", email: "x", dob: "1990-05-03", fechaCumpleanos: "2026-05-03" },
  ]),
}));
vi.mock("@/modules/clientes/consultas", () => consultas);

const cliente = await import("./clientes/[id]/route");
const riesgo = await import("./riesgo/route");
const cumpleanos = await import("./cumpleanos/route");

const peticion = (authorization?: string, query = "") =>
  new Request(`http://localhost:3000/api/fidelizacion/x${query}`, { headers: authorization ? { authorization } : {} });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const BIEN = `Bearer ${TOKEN_VALIDO}`;

function esperarCors(r: Response) {
  expect(r.headers.get("access-control-allow-origin")).toBe("*");
}

describe("endpoints de validación", () => {
  beforeEach(() => {
    consultas.obtenerDetalleCliente.mockReset();
    estado.actualizaciones = 0;
  });

  it("OPTIONS responde 204 con CORS y sin pedir token", async () => {
    for (const ruta of [cliente, riesgo, cumpleanos]) {
      const r = ruta.OPTIONS();
      expect(r.status).toBe(204);
      esperarCors(r);
      expect(r.headers.get("access-control-allow-headers")).toContain("Authorization");
      expect(r.headers.get("access-control-allow-methods")).toContain("GET");
    }
  });

  it.each([
    ["sin header", undefined],
    ["token equivocado", "Bearer leal_otro"],
    ["otro esquema", `Basic ${TOKEN_VALIDO}`],
    ["sin la palabra Bearer", TOKEN_VALIDO],
  ])("401 %s, con CORS, en los tres endpoints", async (_caso, header) => {
    const respuestas = [
      await cliente.GET(peticion(header), ctx("1")),
      await riesgo.GET(peticion(header), {}),
      await cumpleanos.GET(peticion(header), {}),
    ];
    for (const r of respuestas) {
      expect(r.status).toBe(401);
      esperarCors(r);
      expect(r.headers.get("www-authenticate")).toBe("Bearer");
      expect(await r.json()).toEqual({ error: "Token inválido o ausente" });
    }
    expect(consultas.obtenerDetalleCliente).not.toHaveBeenCalled();
  });

  it("cliente: 200 con las llaves exactas y el uso del token registrado", async () => {
    consultas.obtenerDetalleCliente.mockResolvedValue({
      id: 241, name: "Ana", email: "a@ejemplo.com", phone: null, dob: null, nivel: "Oro",
      puntos: 500, puntosDisponibles: 300, gasto12m: "450000.10", ultimaActividad: null,
      enRiesgo: false, diasSinActividad: null, cumpleanos: null,
      movimientos: [{ fecha: "2026-03-10", tipo: "canje", referencia: "canje:18", puntos: -200 }],
    });
    const r = await cliente.GET(peticion(BIEN), ctx("241"));
    expect(r.status).toBe(200);
    esperarCors(r);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const cuerpo = await r.json();
    expect(Object.keys(cuerpo).sort()).toEqual(
      ["cliente_id", "dias_sin_actividad", "en_riesgo", "gasto_12m", "movimientos", "nivel", "puntos", "puntos_disponibles"],
    );
    expect(cuerpo.gasto_12m).toBe(450000.1);
    expect(cuerpo.dias_sin_actividad).toBeNull();
    expect(consultas.obtenerDetalleCliente).toHaveBeenCalledWith(241);
    expect(estado.actualizaciones).toBe(1); // last_used_at
  });

  it.each(["abc", "1.5", "-3", "0x10", "9999999999"])("cliente: id %j no numérico → 404 sin consultar", async (id) => {
    const r = await cliente.GET(peticion(BIEN), ctx(id));
    expect(r.status).toBe(404);
    esperarCors(r);
    expect(consultas.obtenerDetalleCliente).not.toHaveBeenCalled();
  });

  it("cliente inexistente → 404 con CORS", async () => {
    consultas.obtenerDetalleCliente.mockResolvedValue(null);
    const r = await cliente.GET(peticion(BIEN), ctx("123456"));
    expect(r.status).toBe(404);
    esperarCors(r);
    expect(await r.json()).toEqual({ error: "Cliente no encontrado" });
  });

  it("un error interno responde 500 sin detalles y con CORS", async () => {
    consultas.obtenerDetalleCliente.mockRejectedValue(new Error("conexión: postgres://secreto"));
    const r = await cliente.GET(peticion(BIEN), ctx("5"));
    expect(r.status).toBe(500);
    esperarCors(r);
    expect(JSON.stringify(await r.json())).not.toContain("secreto");
  });

  it("riesgo y cumpleaños: listas con el formato del PDF", async () => {
    const r1 = await riesgo.GET(peticion(BIEN), {});
    expect(r1.status).toBe(200);
    esperarCors(r1);
    expect(await r1.json()).toEqual([{ cliente_id: 192, dias_sin_actividad: 140 }]);

    const r2 = await cumpleanos.GET(peticion(BIEN), {});
    expect(r2.status).toBe(200);
    esperarCors(r2);
    expect(await r2.json()).toEqual([{ cliente_id: 77, fecha_cumpleanos: "2026-05-03" }]);
  });

  describe("paginación opcional", () => {
    const movimientos = Array.from({ length: 5 }, (_, i) => ({
      fecha: `2026-03-0${i + 1}`, tipo: "pago", referencia: `pago:${i + 1}`, puntos: 10,
    }));
    const detalle = {
      id: 9, name: "x", email: "x", phone: null, dob: null, nivel: "Bronce", puntos: 50, puntosDisponibles: 50,
      gasto12m: "500.00", ultimaActividad: "2026-03-05", enRiesgo: false, diasSinActividad: 56, cumpleanos: null,
      movimientos,
    };

    it("sin page ni per_page las listas siguen completas (como pide el PDF)", async () => {
      const r = await riesgo.GET(peticion(BIEN), {});
      expect(Array.isArray(await r.json())).toBe(true);
    });

    it("riesgo y cumpleaños con page → { data, meta }", async () => {
      consultas.listarEnRiesgo.mockResolvedValueOnce(
        Array.from({ length: 3 }, (_, i) => ({ id: i + 1, name: "x", email: "x", ultimaActividad: "2025-01-01", diasSinActividad: 100 - i })),
      );
      const r = await riesgo.GET(peticion(BIEN, "?page=2&per_page=2"), {});
      expect(r.status).toBe(200);
      esperarCors(r);
      expect(await r.json()).toEqual({
        data: [{ cliente_id: 3, dias_sin_actividad: 98 }],
        meta: { total: 3, page: 2, per_page: 2, total_pages: 2, has_more: false },
      });

      const c = await cumpleanos.GET(peticion(BIEN, "?per_page=5"), {});
      expect(await c.json()).toEqual({
        data: [{ cliente_id: 77, fecha_cumpleanos: "2026-05-03" }],
        meta: { total: 1, page: 1, per_page: 5, total_pages: 1, has_more: false },
      });
    });

    it("cliente con page → movimientos de esa página y movimientos_meta; el resto igual", async () => {
      consultas.obtenerDetalleCliente.mockResolvedValue(detalle);
      const r = await cliente.GET(peticion(BIEN, "?page=2&per_page=2"), ctx("9"));
      const cuerpo = await r.json();
      expect(cuerpo.puntos).toBe(50);
      expect(cuerpo.movimientos.map((m: { referencia: string }) => m.referencia)).toEqual(["pago:3", "pago:4"]);
      expect(cuerpo.movimientos_meta).toEqual({ total: 5, page: 2, per_page: 2, total_pages: 3, has_more: true });

      const completo = await (await cliente.GET(peticion(BIEN), ctx("9"))).json();
      expect(completo.movimientos).toHaveLength(5);
      expect(completo).not.toHaveProperty("movimientos_meta");
    });

    it("page inválido → 400 con CORS; sin token sigue siendo 401", async () => {
      for (const r of [
        await riesgo.GET(peticion(BIEN, "?page=0"), {}),
        await cumpleanos.GET(peticion(BIEN, "?per_page=5000"), {}),
        await cliente.GET(peticion(BIEN, "?page=abc"), ctx("9")),
      ]) {
        expect(r.status).toBe(400);
        esperarCors(r);
      }
      expect((await riesgo.GET(peticion(undefined, "?page=0"), {})).status).toBe(401);
    });
  });
});
