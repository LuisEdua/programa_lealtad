import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { correoConfigurado, enviarCorreo, type Correo } from "./brevo";

// Valores inventados: nunca una key real en las pruebas.
const KEY = "xkeysib-de-prueba";
const correo: Correo = {
  para: { email: "ana@ejemplo.com", nombre: "Ana" },
  asunto: "Hola",
  html: "<p>Secreto123</p>",
  texto: "Secreto123",
};

describe("enviarCorreo (Brevo)", () => {
  const fetchFalso = vi.fn();
  let errores: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubEnv("BREVO_API_KEY", KEY);
    vi.stubEnv("CORREO_REMITENTE", "lealtad@ejemplo.com");
    vi.stubEnv("CORREO_REMITENTE_NOMBRE", "");
    vi.stubGlobal("fetch", fetchFalso);
    errores = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchFalso.mockReset();
    errores.mockRestore();
  });

  it("sin configuración no llama a Brevo", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    expect(correoConfigurado()).toBe(false);
    expect(await enviarCorreo(correo)).toEqual({ enviado: false, motivo: "El envío de correos no está configurado" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("manda la petición con el formato de Brevo y la key en el header", async () => {
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ messageId: "<1@relay>" }), { status: 201 }));
    expect(await enviarCorreo(correo)).toEqual({ enviado: true });

    const [url, opciones] = fetchFalso.mock.calls[0]!;
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(opciones.method).toBe("POST");
    expect(opciones.headers["api-key"]).toBe(KEY);
    expect(JSON.parse(opciones.body)).toEqual({
      sender: { email: "lealtad@ejemplo.com", name: "Programa de lealtad" },
      to: [{ email: "ana@ejemplo.com", name: "Ana" }],
      subject: "Hola",
      htmlContent: "<p>Secreto123</p>",
      textContent: "Secreto123",
    });
  });

  it("si Brevo rechaza, devuelve el motivo y no registra el contenido ni la key", async () => {
    fetchFalso.mockResolvedValue(
      new Response(JSON.stringify({ code: "unauthorized", message: "Key not found" }), { status: 401 }),
    );
    expect(await enviarCorreo(correo)).toEqual({
      enviado: false,
      motivo: "Brevo rechazó el envío (401: Key not found)",
    });
    const registrado = errores.mock.calls.flat().join(" ");
    expect(registrado).toContain("401");
    expect(registrado).not.toContain("Secreto123");
    expect(registrado).not.toContain(KEY);
  });

  it("si no hay conexión o tarda demasiado, no lanza", async () => {
    fetchFalso.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await enviarCorreo(correo)).toEqual({ enviado: false, motivo: "No se pudo conectar con Brevo" });
    fetchFalso.mockRejectedValueOnce(new DOMException("tiempo", "TimeoutError"));
    expect(await enviarCorreo(correo)).toEqual({ enviado: false, motivo: "Brevo no respondió a tiempo" });
  });
});
