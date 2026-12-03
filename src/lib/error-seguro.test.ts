import { describe, expect, it } from "vitest";
import { errorParaLog } from "./error-seguro";

describe("errorParaLog", () => {
  it("no deja pasar la contraseña de una URL de Postgres, aunque venga en la causa", () => {
    const causa = Object.assign(new Error("connect failed"), {
      config: { connectionString: "postgresql://usuario:CLAVE123@host/db" },
    });
    const error = new Error("Failed query: select 1\nparams: ana@ejemplo.com,$2a$12$hash", { cause: causa });
    const texto = errorParaLog(error);
    expect(texto).toContain("Failed query: select 1");
    expect(texto).toContain("causa: Error: connect failed");
    expect(texto).not.toContain("CLAVE123");
    expect(texto).not.toContain("ana@ejemplo.com");
    expect(texto).toContain("params: [omitidos]");
  });

  it("tapa la contraseña si la URL está en el mensaje", () => {
    const texto = errorParaLog(new Error("no conecta a postgres://yo:secreta@ep-x.neon.tech/db"));
    expect(texto).toContain("postgres://yo:***@ep-x.neon.tech/db");
    expect(texto).not.toContain("secreta");
  });

  it("acepta causas que no son Error y valores raros", () => {
    expect(errorParaLog(new Error("a", { cause: { message: "evento de WebSocket" } }))).toContain("causa: evento de WebSocket");
    expect(errorParaLog("texto")).toBe("texto");
    expect(errorParaLog(42)).toBe("error sin mensaje");
  });
});
