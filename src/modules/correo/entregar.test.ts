import { beforeEach, describe, expect, it, vi } from "vitest";

const envio = vi.hoisted(() => ({ resultado: { enviado: true } as { enviado: boolean; motivo?: string }, llamadas: 0 }));
vi.mock("./brevo", () => ({
  enviarCorreo: async () => {
    envio.llamadas++;
    return envio.resultado;
  },
}));
const { entregarContrasena } = await import("./entregar");

const correo = { para: { email: "a@ejemplo.com" }, asunto: "x", html: "x", texto: "x" };

describe("entregarContrasena: un solo camino", () => {
  beforeEach(() => {
    envio.llamadas = 0;
  });

  it("sin correo pedido: la contraseña va en la respuesta y no se llama a Brevo", async () => {
    expect(await entregarContrasena("Temp123", null)).toEqual({ correoEnviado: false, contrasenaTemporal: "Temp123" });
    expect(envio.llamadas).toBe(0);
  });

  it("correo enviado: la respuesta NO trae la contraseña", async () => {
    envio.resultado = { enviado: true };
    const r = await entregarContrasena("Temp123", correo);
    expect(r).toEqual({ correoEnviado: true });
    expect(JSON.stringify(r)).not.toContain("Temp123");
  });

  it("correo fallido: la contraseña vuelve para mostrarse una vez, con el motivo", async () => {
    envio.resultado = { enviado: false, motivo: "Brevo no respondió a tiempo" };
    expect(await entregarContrasena("Temp123", correo)).toEqual({
      correoEnviado: false,
      contrasenaTemporal: "Temp123",
      motivoCorreo: "Brevo no respondió a tiempo",
    });
  });
});
