import { describe, expect, it } from "vitest";
import { evaluarAcceso, type UsuarioActual } from "./acceso";
import { PERMISOS, ROLES_INICIALES, TODOS_LOS_PERMISOS, type Permiso } from "./catalogo";

function usuarioCon(permisos: Permiso[], extra: Partial<UsuarioActual> = {}): UsuarioActual {
  return {
    id: 1,
    email: "x@ejemplo.com",
    name: "X",
    roleId: 1,
    roleName: "Rol",
    mustChangePassword: false,
    sessionId: "s",
    permisos: new Set(permisos),
    ...extra,
  };
}

describe("evaluarAcceso", () => {
  it("401 sin sesión", () => {
    expect(evaluarAcceso(null, PERMISOS.VER_RESUMEN)).toBe(401);
    expect(evaluarAcceso(null, null)).toBe(401);
  });

  it("403 sin el permiso, 200 con el permiso", () => {
    const u = usuarioCon([PERMISOS.VER_RESUMEN]);
    expect(evaluarAcceso(u, PERMISOS.GESTIONAR_USUARIOS)).toBe(403);
    expect(evaluarAcceso(u, PERMISOS.VER_RESUMEN)).toBe(200);
  });

  it("permiso null: basta con tener sesión", () => {
    expect(evaluarAcceso(usuarioCon([]), null)).toBe(200);
  });

  it("con cambio de contraseña pendiente todo es 403, salvo lo permitido", () => {
    const u = usuarioCon(TODOS_LOS_PERMISOS, { mustChangePassword: true });
    expect(evaluarAcceso(u, PERMISOS.VER_RESUMEN)).toBe(403);
    expect(evaluarAcceso(u, null, { permitirCambioPendiente: true })).toBe(200);
  });

  // Matriz completa de la sección 3: cada rol inicial contra cada permiso.
  for (const rol of ROLES_INICIALES) {
    it(`matriz de permisos: ${rol.nombre}`, () => {
      const u = usuarioCon(rol.permisos);
      for (const permiso of TODOS_LOS_PERMISOS) {
        expect(evaluarAcceso(u, permiso), permiso).toBe(rol.permisos.includes(permiso) ? 200 : 403);
      }
    });
  }
});
