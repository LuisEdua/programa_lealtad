import { describe, expect, it } from "vitest";
import {
  DESCRIPCION_PERMISOS,
  PERMISOS,
  ROL_ADMINISTRADOR,
  ROLES_INICIALES,
  TODOS_LOS_PERMISOS,
  type Permiso,
} from "./catalogo";

// Busca un rol inicial por nombre (falla la prueba si no existe).
function permisosDe(nombre: string): Permiso[] {
  const rol = ROLES_INICIALES.find((r) => r.nombre === nombre);
  if (!rol) throw new Error(`No existe el rol ${nombre}`);
  return rol.permisos;
}

describe("catálogo de permisos", () => {
  it("tiene los 12 permisos de la sección 3 más enviar_cupones (fase 12), sin repetidos", () => {
    expect(TODOS_LOS_PERMISOS).toHaveLength(13);
    expect(new Set(TODOS_LOS_PERMISOS).size).toBe(13);
  });

  it("cada permiso tiene descripción", () => {
    for (const p of TODOS_LOS_PERMISOS) {
      expect(DESCRIPCION_PERMISOS[p]).toBeTruthy();
    }
  });
});

describe("roles iniciales", () => {
  it("existen los tres roles del PDF", () => {
    expect(ROLES_INICIALES.map((r) => r.nombre)).toEqual([
      "Administrador",
      "Gerente",
      "Atención a clientes",
    ]);
  });

  it("Administrador tiene todos los permisos", () => {
    expect([...permisosDe(ROL_ADMINISTRADOR)].sort()).toEqual([...TODOS_LOS_PERMISOS].sort());
  });

  it("Gerente tiene todo menos sincronizar, usuarios, roles y tokens", () => {
    const gerente = permisosDe("Gerente");
    expect(gerente).toHaveLength(9); // los 8 del PDF + enviar_cupones
    for (const prohibido of [
      PERMISOS.EJECUTAR_SINCRONIZACION,
      PERMISOS.GESTIONAR_USUARIOS,
      PERMISOS.GESTIONAR_ROLES,
      PERMISOS.GESTIONAR_TOKENS,
    ]) {
      expect(gerente).not.toContain(prohibido);
    }
  });

  it("Atención a clientes tiene exactamente sus 5 permisos", () => {
    expect([...permisosDe("Atención a clientes")].sort()).toEqual(
      [
        PERMISOS.VER_RESUMEN,
        PERMISOS.BUSCAR_CLIENTE,
        PERMISOS.VER_LISTAS,
        PERMISOS.GESTIONAR_CANJES,
        PERMISOS.GESTIONAR_ACCESO_PORTAL,
      ].sort(),
    );
  });

  it("ningún rol usa un permiso que no esté en el catálogo", () => {
    for (const rol of ROLES_INICIALES) {
      for (const p of rol.permisos) expect(TODOS_LOS_PERMISOS).toContain(p);
    }
  });
});
