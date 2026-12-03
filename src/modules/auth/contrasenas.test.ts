import { describe, expect, it } from "vitest";
import {
  generarContrasenaTemporal,
  hashContrasena,
  validarNuevaContrasena,
  verificarContrasena,
} from "./contrasenas";

describe("hash de contraseñas", () => {
  it("el hash no contiene la contraseña y se verifica bien", async () => {
    const hash = await hashContrasena("Prueba12345");
    expect(hash).not.toContain("Prueba12345");
    expect(hash.startsWith("$2")).toBe(true); // formato bcrypt
    expect(await verificarContrasena("Prueba12345", hash)).toBe(true);
    expect(await verificarContrasena("prueba12345", hash)).toBe(false);
  });
});

describe("contraseña temporal", () => {
  it("tiene 14 caracteres sin letras ambiguas", () => {
    const c = generarContrasenaTemporal();
    expect(c).toHaveLength(14);
    expect(c).not.toMatch(/[0O1lI]/);
  });

  it("es distinta cada vez", () => {
    const muestras = new Set(Array.from({ length: 200 }, () => generarContrasenaTemporal()));
    expect(muestras.size).toBe(200);
  });
});

describe("validarNuevaContrasena", () => {
  const datos = { email: "ana.lopez@ejemplo.com", nombre: "Ana López", dob: "1980-06-06" };

  it("acepta una contraseña razonable", () => {
    expect(validarNuevaContrasena("Girasol-Azul-2931", datos)).toBeNull();
  });

  it.each([
    ["corta", "Ab1"],
    ["sin números", "SoloLetrasLargas"],
    ["sin letras", "12345678901"],
    ["común", "password123"],
    ["con el correo", "ana.lopez2026"],
    ["con el nombre", "LopezSegura99"],
    ["fecha AAAAMMDD", "clave19800606"],
    ["fecha DDMMAAAA", "x06061980yz"],
    ["fecha DDMMAA", "hola060680abc"],
    ["fecha con guiones", "fecha1980-06-06"],
  ])("rechaza: %s", (_caso, contrasena) => {
    expect(validarNuevaContrasena(contrasena, datos)).not.toBeNull();
  });

  it("rechaza más de 72 bytes (límite de bcrypt)", () => {
    expect(validarNuevaContrasena("a1".repeat(40))).toMatch(/72/);
  });
});
