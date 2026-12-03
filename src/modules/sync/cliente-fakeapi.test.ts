import { describe, expect, it, vi } from "vitest";
import { ClienteFakeApi, ErrorFuente } from "./cliente-fakeapi";

// Respuesta falsa de fakeapi.dev.
function pagina(data: unknown[], totalPaginas: number, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify({ data, meta: { total_pages: totalPaginas } }), {
    status: 200,
    headers: { "x-ratelimit-limit": "1000", "x-ratelimit-remaining": "990", ...headers },
  });
}
const estado = (status: number, headers: Record<string, string> = {}) =>
  new Response("{}", { status, headers });

function crearCliente(respuestas: (Response | Error)[]) {
  const fetch = vi.fn(async () => {
    const siguiente = respuestas.shift();
    if (!siguiente) throw new Error("no hay más respuestas preparadas");
    if (siguiente instanceof Error) throw siguiente;
    return siguiente;
  });
  const esperas: number[] = [];
  const cliente = new ClienteFakeApi({
    apiKey: "clave-de-prueba",
    fetch: fetch as unknown as typeof globalThis.fetch,
    esperar: async (ms) => {
      esperas.push(ms);
    },
    ahora: () => 1_000_000_000_000,
  });
  return { cliente, fetch, esperas };
}

describe("ClienteFakeApi", () => {
  it("recorre todas las páginas con per_page=100 y manda la key como Bearer", async () => {
    const { cliente, fetch } = crearCliente([pagina([{ id: 1 }], 3), pagina([{ id: 2 }], 3), pagina([{ id: 3 }], 3)]);
    expect(await cliente.descargarTodo("users")).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(cliente.requests).toBe(3);

    const [url, opciones] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("https://fakeapi.dev/api/v1/users?page=2&per_page=100");
    expect((opciones.headers as Record<string, string>).Authorization).toBe("Bearer clave-de-prueba");
  });

  it("ante 429 espera lo que dice Retry-After y reintenta", async () => {
    const { cliente, esperas } = crearCliente([estado(429, { "retry-after": "3" }), pagina([{ id: 1 }], 1)]);
    expect(await cliente.descargarTodo("orders")).toHaveLength(1);
    expect(esperas).toEqual([3000]);
    expect(cliente.requests).toBe(2); // el reintento también cuenta
  });

  it("sin Retry-After, espera hasta X-RateLimit-Reset", async () => {
    const reset = String(1_000_000_000_000 / 1000 + 5); // 5 s después de "ahora"
    const { cliente, esperas } = crearCliente([estado(429, { "x-ratelimit-reset": reset }), pagina([], 1)]);
    await cliente.descargarTodo("orders");
    expect(esperas).toEqual([5000]);
  });

  it("si el límite se libera hasta dentro de mucho, se rinde con un error claro", async () => {
    const reset = String(1_000_000_000_000 / 1000 + 30 * 60); // 30 minutos
    const { cliente } = crearCliente([estado(429, { "x-ratelimit-reset": reset })]);
    await expect(cliente.descargarTodo("payments")).rejects.toThrow(/agotado; se libera en 30 min/);
  });

  it("reintenta errores 5xx y de red con backoff exponencial", async () => {
    const { cliente, esperas } = crearCliente([estado(503), new Error("ECONNRESET"), pagina([{ id: 1 }], 1)]);
    expect(await cliente.descargarTodo("users")).toHaveLength(1);
    expect(esperas).toEqual([1000, 2000]);
  });

  it("no reintenta un 401 (key inválida)", async () => {
    const { cliente } = crearCliente([estado(401)]);
    await expect(cliente.descargarTodo("users")).rejects.toThrow(ErrorFuente);
    expect(cliente.requests).toBe(1);
  });

  it("el mensaje de error nunca contiene la key", async () => {
    const { cliente } = crearCliente([estado(401)]);
    await expect(cliente.descargarTodo("users")).rejects.toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("clave-de-prueba") }),
    );
  });

  it("guarda el último X-RateLimit-Remaining visto", async () => {
    const { cliente } = crearCliente([pagina([], 1, { "x-ratelimit-remaining": "42" })]);
    await cliente.descargarTodo("users");
    expect(cliente.limite).toEqual({ limite: 1000, restantes: 42 });
  });

  it("se rinde si se pasa de la fecha límite", async () => {
    const cliente = new ClienteFakeApi({
      apiKey: "k",
      fetch: (async () => pagina([], 1)) as unknown as typeof fetch,
      ahora: () => 2000,
      fechaLimite: 1000,
    });
    await expect(cliente.descargarTodo("users")).rejects.toThrow(/Se acabó el tiempo/);
    expect(cliente.requests).toBe(0);
  });

  it("rechaza una respuesta sin data o sin meta", async () => {
    const { cliente } = crearCliente([new Response(JSON.stringify({ items: [] }), { status: 200 })]);
    await expect(cliente.descargarTodo("users")).rejects.toThrow(/Respuesta inesperada/);
  });
});
