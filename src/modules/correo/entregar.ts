/**
 * Entrega de una contraseña temporal: por correo o, si no se pudo, en pantalla.
 *
 * La contraseña se entrega UNA sola vez por UN solo camino:
 * - si el correo salió, la respuesta de la API ya no la trae (nadie más la ve);
 * - si no se pidió correo o falló el envío, la respuesta la trae para mostrarla una vez.
 */
import { enviarCorreo, type Correo } from "./brevo";

export type Entrega =
  | { correoEnviado: true }
  | { correoEnviado: false; contrasenaTemporal: string; motivoCorreo?: string };

export async function entregarContrasena(
  contrasena: string,
  correo: Correo | null, // null = no se pidió enviar correo
): Promise<Entrega> {
  if (!correo) return { correoEnviado: false, contrasenaTemporal: contrasena };
  const resultado = await enviarCorreo(correo);
  if (resultado.enviado) return { correoEnviado: true };
  return { correoEnviado: false, contrasenaTemporal: contrasena, motivoCorreo: resultado.motivo };
}
