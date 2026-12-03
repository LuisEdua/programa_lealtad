import { describe, expect, it } from "vitest";
import { reglaUltimoAdministrador, reglaUltimoRolConGestionDeRoles } from "./reglas";

describe("regla del último administrador", () => {
  it("bloquea desactivar (o cambiar de rol) al único administrador activo", () => {
    expect(
      reglaUltimoAdministrador({ adminsActivos: 1, eraAdminActivo: true, seraAdminActivo: false }),
    ).not.toBeNull();
  });

  it("permite si queda otro administrador activo", () => {
    expect(
      reglaUltimoAdministrador({ adminsActivos: 2, eraAdminActivo: true, seraAdminActivo: false }),
    ).toBeNull();
  });

  it("no aplica a usuarios que no son administradores", () => {
    expect(
      reglaUltimoAdministrador({ adminsActivos: 1, eraAdminActivo: false, seraAdminActivo: false }),
    ).toBeNull();
  });

  it("editar el nombre del último administrador está bien (sigue siéndolo)", () => {
    expect(
      reglaUltimoAdministrador({ adminsActivos: 1, eraAdminActivo: true, seraAdminActivo: true }),
    ).toBeNull();
  });
});

describe("regla del último rol con gestionar roles", () => {
  it("bloquea quitar el permiso al único rol que lo tiene", () => {
    expect(
      reglaUltimoRolConGestionDeRoles({ rolesConPermiso: 1, loTenia: true, loTendra: false }),
    ).not.toBeNull();
  });

  it("permite si otro rol también lo tiene", () => {
    expect(
      reglaUltimoRolConGestionDeRoles({ rolesConPermiso: 2, loTenia: true, loTendra: false }),
    ).toBeNull();
  });

  it("permite agregar o conservar el permiso", () => {
    expect(
      reglaUltimoRolConGestionDeRoles({ rolesConPermiso: 1, loTenia: true, loTendra: true }),
    ).toBeNull();
    expect(
      reglaUltimoRolConGestionDeRoles({ rolesConPermiso: 1, loTenia: false, loTendra: true }),
    ).toBeNull();
  });
});
