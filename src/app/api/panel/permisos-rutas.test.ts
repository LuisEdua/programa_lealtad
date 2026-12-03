/**
 * Matriz de permisos de las rutas del panel (fases 3 y 4): cada rol inicial contra cada ruta.
 *
 * Se simula el usuario en sesión (sin base de datos). Para los roles que SÍ
 * tienen permiso se manda un cuerpo o un id inválido: la ruta responde 400/404
 * antes de tocar la base, lo que prueba que la guarda dejó pasar la petición.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsuarioActual } from "@/modules/permisos/acceso";
import { PERMISOS, ROLES_INICIALES, type Permiso } from "@/modules/permisos/catalogo";

const sesion = vi.hoisted(() => ({ usuario: null as UsuarioActual | null }));
vi.mock("@/modules/permisos/usuario-actual", () => ({ obtenerUsuarioActual: async () => sesion.usuario }));

const usuarios = await import("./usuarios/route");
const usuario = await import("./usuarios/[id]/route");
const restablecer = await import("./usuarios/[id]/restablecer/route");
const roles = await import("./roles/route");
const rol = await import("./roles/[id]/route");
const tokens = await import("./tokens/route");
const token = await import("./tokens/[id]/route");
const sync = await import("./sync/route");

type Llamada = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const RUTAS: { nombre: string; permiso: Permiso; metodo: string; llamar: Llamada }[] = [
  { nombre: "POST /usuarios", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "POST", llamar: usuarios.POST },
  { nombre: "PATCH /usuarios/:id", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "PATCH", llamar: usuario.PATCH },
  { nombre: "POST /usuarios/:id/restablecer", permiso: PERMISOS.GESTIONAR_USUARIOS, metodo: "POST", llamar: restablecer.POST },
  { nombre: "POST /roles", permiso: PERMISOS.GESTIONAR_ROLES, metodo: "POST", llamar: roles.POST },
  { nombre: "PUT /roles/:id", permiso: PERMISOS.GESTIONAR_ROLES, metodo: "PUT", llamar: rol.PUT },
  { nombre: "POST /tokens", permiso: PERMISOS.GESTIONAR_TOKENS, metodo: "POST", llamar: tokens.POST },
  { nombre: "DELETE /tokens/:id", permiso: PERMISOS.GESTIONAR_TOKENS, metodo: "DELETE", llamar: token.DELETE },
];

// La sincronización no tiene cuerpo que validar; se prueba aparte con un ejecutor simulado.
vi.mock("@/modules/sync/ejecutar", () => ({
  ejecutarSincronizacion: async () => ({ id: 1, status: "success", requests: 0, duracionMs: 0, resumen: {} }),
}));

// Petición con cuerpo vacío (inválido) e id no numérico: nunca llega a la base.
const peticion = (metodo: string) =>
  new Request("http://localhost:3000/api/panel/x", {
    method: metodo,
    headers: { host: "localhost:3000", "content-type": "application/json" },
    body: metodo === "DELETE" ? undefined : "{}",
  });
const ctx = { params: Promise.resolve({ id: "no-es-numero" }) };

function usuarioDeRol(permisos: Permiso[]): UsuarioActual {
  return {
    id: 99,
    email: "x@ejemplo.com",
    name: "X",
    roleId: 1,
    roleName: "Rol",
    mustChangePassword: false,
    sessionId: "s",
    permisos: new Set(permisos),
  };
}

describe("POST /api/panel/sync (fase 4)", () => {
  it("401 sin sesión", async () => {
    sesion.usuario = null;
    expect((await sync.POST(peticion("POST"), ctx)).status).toBe(401);
  });

  for (const rolInicial of ROLES_INICIALES) {
    const puede = rolInicial.permisos.includes(PERMISOS.EJECUTAR_SINCRONIZACION);
    it(`${rolInicial.nombre} → ${puede ? "200" : "403"}`, async () => {
      sesion.usuario = usuarioDeRol(rolInicial.permisos);
      expect((await sync.POST(peticion("POST"), ctx)).status).toBe(puede ? 200 : 403);
    });
  }
});

describe("rutas de la fase 3", () => {
  beforeEach(() => {
    sesion.usuario = null;
  });

  for (const ruta of RUTAS) {
    it(`${ruta.nombre}: 401 sin sesión`, async () => {
      expect((await ruta.llamar(peticion(ruta.metodo), ctx)).status).toBe(401);
    });

    for (const rolInicial of ROLES_INICIALES) {
      const puede = rolInicial.permisos.includes(ruta.permiso);
      it(`${ruta.nombre}: ${rolInicial.nombre} → ${puede ? "pasa la guarda" : "403"}`, async () => {
        sesion.usuario = usuarioDeRol(rolInicial.permisos);
        const { status } = await ruta.llamar(peticion(ruta.metodo), ctx);
        if (puede) expect([400, 404]).toContain(status);
        else expect(status).toBe(403);
      });
    }
  }
});
