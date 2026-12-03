/**
 * Textos de los correos. Funciones puras: reciben los datos y devuelven el correo listo
 * (asunto, HTML y texto plano). Todo dato que viene de fuera se escapa antes de ir al HTML.
 */
import type { Correo } from "./brevo";

/** Escapa los caracteres especiales de HTML: un nombre como "<b>Ana</b>" se ve tal cual. */
export function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type DatosAcceso = { nombre: string; email: string; contrasena: string; urlLogin: string };

function armar(d: DatosAcceso, asunto: string, intro: string): Correo {
  const texto = [
    `Hola, ${d.nombre}:`,
    "",
    intro,
    "",
    `Entra en: ${d.urlLogin}`,
    `Correo: ${d.email}`,
    `Contraseña temporal: ${d.contrasena}`,
    "",
    "Al entrar te pediremos que la cambies por una propia.",
    "Si no esperabas este correo, ignóralo.",
  ].join("\n");

  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a;max-width:520px">
  <p>Hola, ${escaparHtml(d.nombre)}:</p>
  <p>${escaparHtml(intro)}</p>
  <table style="border-collapse:collapse;margin:16px 0">
    <tr><td style="padding:4px 12px 4px 0;color:#64748b">Correo</td><td><strong>${escaparHtml(d.email)}</strong></td></tr>
    <tr><td style="padding:4px 12px 4px 0;color:#64748b">Contraseña temporal</td><td><code style="font-size:16px;background:#f1f5f9;padding:2px 6px;border-radius:4px">${escaparHtml(d.contrasena)}</code></td></tr>
  </table>
  <p><a href="${escaparHtml(d.urlLogin)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Entrar</a></p>
  <p style="color:#64748b">Al entrar te pediremos que la cambies por una propia. Si no esperabas este correo, ignóralo.</p>
</div>`;

  return { para: { email: d.email, nombre: d.nombre }, asunto, html, texto };
}

/** Correo para un usuario nuevo del panel interno. */
export function correoUsuarioNuevo(d: DatosAcceso): Correo {
  return armar(d, "Tu acceso al panel del programa de lealtad", "Se creó tu cuenta en el panel del programa de lealtad.");
}

/** Correo con la contraseña temporal nueva de un usuario del panel (restablecida). */
export function correoContrasenaRestablecida(d: DatosAcceso): Correo {
  return armar(
    d,
    "Tu nueva contraseña del panel del programa de lealtad",
    "Se generó una nueva contraseña temporal para tu cuenta del panel. La anterior ya no sirve.",
  );
}

/** Correo con el acceso al portal de un cliente (nuevo o restablecido). */
export function correoAccesoPortal(d: DatosAcceso & { esNuevo: boolean }): Correo {
  return armar(
    d,
    d.esNuevo ? "Tu acceso al portal de puntos" : "Tu nueva contraseña del portal de puntos",
    d.esNuevo
      ? "Ya puedes consultar tus puntos y canjear recompensas en nuestro portal."
      : "Se generó una nueva contraseña temporal para tu cuenta del portal. La anterior ya no sirve.",
  );
}

type DatosCupon = {
  nombre: string;
  email: string;
  origen: "riesgo" | "cumpleanos";
  recompensa: string; // nombre del descuento en el catálogo
  descuento: string; // "15% de descuento · compra mínima $500.00"
  codigo: string;
  venceEl: string; // YYYY-MM-DD
  urlPortal: string;
};

/** Correo con un cupón de regalo (clientes en riesgo o de cumpleaños). */
export function correoCuponRegalo(d: DatosCupon): Correo {
  const asunto = d.origen === "cumpleanos" ? "¡Feliz cumpleaños! Tienes un cupón de regalo" : "Te extrañamos: tienes un cupón de regalo";
  const intro =
    d.origen === "cumpleanos"
      ? "Para celebrar tu cumpleaños te regalamos este cupón."
      : "Hace tiempo que no te vemos y queremos darte la bienvenida de regreso con este cupón.";

  const texto = [
    `Hola, ${d.nombre}:`,
    "",
    intro,
    "",
    `${d.recompensa}: ${d.descuento}`,
    `Código: ${d.codigo}`,
    `Válido hasta el ${d.venceEl}.`,
    "",
    `También lo ves en tu portal: ${d.urlPortal}`,
  ].join("\n");

  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a;max-width:520px">
  <p>Hola, ${escaparHtml(d.nombre)}:</p>
  <p>${escaparHtml(intro)}</p>
  <p><strong>${escaparHtml(d.recompensa)}</strong><br>${escaparHtml(d.descuento)}</p>
  <p><code style="font-size:20px;background:#f1f5f9;padding:6px 10px;border-radius:6px">${escaparHtml(d.codigo)}</code></p>
  <p style="color:#64748b">Válido hasta el ${escaparHtml(d.venceEl)}.</p>
  <p><a href="${escaparHtml(d.urlPortal)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Ver mi portal</a></p>
</div>`;

  return { para: { email: d.email, nombre: d.nombre }, asunto, html, texto };
}
