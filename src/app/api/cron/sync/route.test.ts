import { beforeEach, describe, expect, it, vi } from "vitest";

// La sincronización real se reemplaza: aquí solo probamos la protección con CRON_SECRET.
const ejecutar = vi.hoisted(() => vi.fn());
vi.mock("@/modules/sync/ejecutar", () => ({ ejecutarSincronizacion: ejecutar }));
vi.mock("@/modules/clientes/api-clientes", () => ({
  PAGINA_INICIAL: { page: 1, perPage: 100 },
  clientesParaApi: async () => ({ data: [], meta: { total: 0, page: 1, per_page: 100, total_pages: 0, has_more: false } }),
}));

const SECRETO = "s".repeat(40); // valor de prueba, no es un secreto real
process.env.CRON_SECRET = SECRETO;
const { GET } = await import("./route");

const peticion = (authorization?: string) =>
  new Request("http://localhost:3000/api/cron/sync", {
    headers: authorization ? { authorization } : {},
  });

describe("GET /api/cron/sync", () => {
  beforeEach(() => {
    ejecutar.mockReset();
    ejecutar.mockResolvedValue({ id: 1, status: "success", requests: 76, duracionMs: 1, resumen: {} });
  });

  it.each([
    ["sin header", undefined],
    ["secreto incorrecto", `Bearer ${"x".repeat(40)}`],
    ["sin la palabra Bearer", SECRETO],
    ["secreto con un carácter de más", `Bearer ${SECRETO}a`],
  ])("401 %s, y no sincroniza", async (_caso, header) => {
    const r = await GET(peticion(header));
    expect(r.status).toBe(401);
    expect(ejecutar).not.toHaveBeenCalled();
  });

  it("con el secreto correcto sincroniza como 'cron'", async () => {
    const r = await GET(peticion(`Bearer ${SECRETO}`));
    expect(r.status).toBe(200);
    expect(ejecutar).toHaveBeenCalledWith({ origen: "cron" });
    expect((await r.json()).clientes.meta.page).toBe(1); // página 1 de clientes ya recalculados
  });

  it("si la sincronización falla responde 502", async () => {
    ejecutar.mockResolvedValue({ id: 2, status: "failed", requests: 3, duracionMs: 1, resumen: {} });
    expect((await GET(peticion(`Bearer ${SECRETO}`))).status).toBe(502);
  });
});
