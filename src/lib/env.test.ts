import { describe, expect, it } from "vitest";
import { leerVariable } from "./env";

// Valores de ejemplo, NO credenciales reales.
const valido = {
  DATABASE_URL: "postgresql://usuario:clave@localhost:5432/lealtad",
  FAKEAPI_KEY: "clave-de-prueba",
  CRON_SECRET: "x".repeat(32),
  BLOB_READ_WRITE_TOKEN: "token-de-prueba",
};

describe("leerVariable", () => {
  it("devuelve el valor de una variable válida", () => {
    expect(leerVariable("DATABASE_URL", valido)).toBe(valido.DATABASE_URL);
  });

  it("falla si falta y dice cuál", () => {
    expect(() => leerVariable("FAKEAPI_KEY", {})).toThrow(/FAKEAPI_KEY: no está definida/);
  });

  it("una variable faltante no afecta a las demás", () => {
    const sinBlob = { ...valido, BLOB_READ_WRITE_TOKEN: "" };
    expect(leerVariable("DATABASE_URL", sinBlob)).toBe(valido.DATABASE_URL);
    expect(() => leerVariable("BLOB_READ_WRITE_TOKEN", sinBlob)).toThrow(/BLOB_READ_WRITE_TOKEN/);
  });

  it("rechaza un CRON_SECRET corto", () => {
    expect(() => leerVariable("CRON_SECRET", { CRON_SECRET: "corto" })).toThrow(/CRON_SECRET/);
  });

  it("rechaza una DATABASE_URL que no es de Postgres", () => {
    expect(() => leerVariable("DATABASE_URL", { DATABASE_URL: "mysql://x" })).toThrow(/DATABASE_URL/);
  });

  it("nunca incluye el valor de un secreto en el mensaje de error", () => {
    const secreto = "valor-super-secreto";
    expect(() => leerVariable("CRON_SECRET", { CRON_SECRET: secreto })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(secreto) }),
    );
  });
});
