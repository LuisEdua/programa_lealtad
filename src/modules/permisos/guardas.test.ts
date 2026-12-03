import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsuarioActual } from "./acceso";
import { PERMISOS } from "./catalogo";

// Simulamos quién está en sesión, sin base de datos ni cookies.
const sesion = vi.hoisted(() => ({ usuario: null as UsuarioActual | null }));
vi.mock("./usuario-actual", () => ({ obtenerUsuarioActual: async () => sesion.usuario }));

const { conPermiso, origenPermitido } = await import("./guardas");

const atencion: UsuarioActual = {
  id: 7,
  email: "atencion@ejemplo.com",
  name: "Atención",
  roleId: 3,
  roleName: "Atención a clientes",
  mustChangePassword: false,
  sessionId: "s",
  permisos: new Set([PERMISOS.VER_RESUMEN, PERMISOS.GESTIONAR_CANJES]),
};

// Handler de ejemplo: si se ejecuta, responde 200.
const ruta = conPermiso(PERMISOS.GESTIONAR_USUARIOS, async () => Response.json({ ok: true }));
const peticion = (headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/x", { method: "POST", headers: { host: "localhost:3000", ...headers } });

describe("conPermiso (rutas de la API)", () => {
  beforeEach(() => {
    sesion.usuario = null;
  });

  it("401 sin sesión", async () => {
    const r = await ruta(peticion(), {});
    expect(r.status).toBe(401);
  });

  it("403 si el rol no tiene el permiso, y el handler no se ejecuta", async () => {
    sesion.usuario = atencion;
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const r = await conPermiso(PERMISOS.GESTIONAR_USUARIOS, handler)(peticion(), {});
    expect(r.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("200 si tiene el permiso", async () => {
    sesion.usuario = { ...atencion, permisos: new Set([PERMISOS.GESTIONAR_USUARIOS]) };
    expect((await ruta(peticion(), {})).status).toBe(200);
  });

  it("403 si la petición viene de otro sitio (CSRF)", async () => {
    sesion.usuario = { ...atencion, permisos: new Set([PERMISOS.GESTIONAR_USUARIOS]) };
    const r = await ruta(peticion({ origin: "https://sitio-malo.com" }), {});
    expect(r.status).toBe(403);
  });
});

describe("origenPermitido", () => {
  it("acepta el mismo origen y peticiones GET", () => {
    expect(origenPermitido(peticion({ origin: "http://localhost:3000" }))).toBe(true);
    expect(origenPermitido(new Request("http://localhost:3000/x", { headers: { origin: "https://otro.com" } }))).toBe(true);
  });
});
