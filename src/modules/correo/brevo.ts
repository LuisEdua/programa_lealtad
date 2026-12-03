/**
 * Envío de correos con Brevo (API de correos transaccionales).
 *
 * POST https://api.brevo.com/v3/smtp/email con el header `api-key`.
 * Éxito: 201 { messageId }. Error: 4xx { code, message }.
 *
 * Reglas:
 * - Solo corre en el servidor: la API key nunca llega al navegador ni a los logs.
 * - Nunca lanza: devuelve si se envió o por qué no. Quien llama decide qué hacer
 *   (por ejemplo, mostrar la contraseña en pantalla si el correo no salió).
 * - No se registra el contenido del correo (puede llevar una contraseña).
 */
const URL_BREVO = "https://api.brevo.com/v3/smtp/email";
const ESPERA_MAXIMA_MS = 10_000;

export type Correo = {
  para: { email: string; nombre?: string };
  asunto: string;
  html: string;
  texto: string;
};

export type ResultadoEnvio = { enviado: true } | { enviado: false; motivo: string };

/** ¿Están las variables de Brevo? Sin ellas el sistema funciona igual, solo que sin correos. */
export function correoConfigurado(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.CORREO_REMITENTE);
}

export async function enviarCorreo(correo: Correo): Promise<ResultadoEnvio> {
  const apiKey = process.env.BREVO_API_KEY;
  const remitente = process.env.CORREO_REMITENTE;
  if (!apiKey || !remitente) return { enviado: false, motivo: "El envío de correos no está configurado" };

  try {
    const respuesta = await fetch(URL_BREVO, {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: { email: remitente, name: process.env.CORREO_REMITENTE_NOMBRE || "Programa de lealtad" },
        to: [{ email: correo.para.email, ...(correo.para.nombre ? { name: correo.para.nombre.slice(0, 70) } : {}) }],
        subject: correo.asunto,
        htmlContent: correo.html,
        textContent: correo.texto,
      }),
      signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
    });
    if (respuesta.ok) return { enviado: true };

    // Brevo explica el error en { code, message }. Se registra solo eso, sin datos del correo.
    const error = (await respuesta.json().catch(() => ({}))) as { code?: string; message?: string };
    console.error(`Brevo respondió ${respuesta.status}: ${error.code ?? "sin código"}`);
    return { enviado: false, motivo: `Brevo rechazó el envío (${respuesta.status}${error.message ? `: ${error.message}` : ""})` };
  } catch (e) {
    const tiempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    console.error(tiempo ? "Brevo no respondió a tiempo" : "No se pudo conectar con Brevo");
    return { enviado: false, motivo: tiempo ? "Brevo no respondió a tiempo" : "No se pudo conectar con Brevo" };
  }
}
