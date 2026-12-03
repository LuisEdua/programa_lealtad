/**
 * Rutas del portal: sesión de cliente obligatoria y aislamiento.
 * El cliente se simula (sin base); `canjear` se reemplaza para ver con qué clientId se llama.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClienteActual } from "@/modules/portal/cliente-actual";

const sesion = vi.hoisted(() => ({ cliente: null as ClienteActual | null }));
vi.mock("@/modules/portal/cliente-actual", () => ({ obtenerClienteActual: async () => sesion.cliente }));

const canjear = vi.hoisted(() => vi.fn());
vi.mock("@/modules/recompensas/canje", () => ({ canjear }));
vi.mock("@/lib/auditoria", () => ({ registrarAuditoria: async () => undefined }));

const canjes = await import("./canjes/route");
const cambiar = await import("./cambiar-contrasena/route");

const cliente = (cambios: Partial<ClienteActual> = {}): ClienteActual => ({
  accountId: 10,
  clientId: 241,
  name: "Ana",
  email: "ana@ejemplo.com",
  dob: "1990-05-03",
  mustChangePassword: false,
  sessionId: "s",
  ...cambios,
});

const post = (cuerpo: unknown, origen?: string) =>
  new Request("http://localhost:3000/api/portal/canjes", {
    method: "POST",
    headers: { host: "localhost:3000", "content-type": "application/json", ...(origen ? { origin: origen } : {}) },
    body: JSON.stringify(cuerpo),
  });

describe("POST /api/portal/canjes", () => {
  beforeEach(() => {
    sesion.cliente = null;
    canjear.mockReset();
    canjear.mockResolvedValue({ canjeId: 1, status: "pending", puntos: 100, cupon: null });
  });

  it("401 sin sesión de portal", async () => {
    expect((await canjes.POST(post({ rewardId: 1 }), {})).status).toBe(401);
    expect(canjear).not.toHaveBeenCalled();
  });

  it("403 si debe cambiar su contraseña", async () => {
    sesion.cliente = cliente({ mustChangePassword: true });
    expect((await canjes.POST(post({ rewardId: 1 }), {})).status).toBe(403);
  });

  it("403 desde otro sitio (CSRF)", async () => {
    sesion.cliente = cliente();
    expect((await canjes.POST(post({ rewardId: 1 }, "https://malicioso.example"), {})).status).toBe(403);
  });

  it("400 sin rewardId válido", async () => {
    sesion.cliente = cliente();
    expect((await canjes.POST(post({ rewardId: "1; drop" }), {})).status).toBe(400);
  });

  it("aislamiento: usa el cliente de la sesión aunque el cuerpo traiga otro clientId", async () => {
    sesion.cliente = cliente({ clientId: 241 });
    const r = await canjes.POST(post({ rewardId: 7, clientId: 999 }), {});
    expect(r.status).toBe(201);
    expect(canjear).toHaveBeenCalledWith(241, 7);
  });
});

describe("POST /api/portal/cambiar-contrasena", () => {
  it("401 sin sesión", async () => {
    sesion.cliente = null;
    const req = new Request("http://localhost:3000/api/portal/cambiar-contrasena", {
      method: "POST",
      headers: { host: "localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ actual: "a", nueva: "b" }),
    });
    expect((await cambiar.POST(req, {})).status).toBe(401);
  });
});
