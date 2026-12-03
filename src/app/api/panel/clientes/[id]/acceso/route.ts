import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio, leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { entregarContrasena } from "@/modules/correo/entregar";
import { correoAccesoPortal } from "@/modules/correo/plantillas";
import { urlDeLaApp } from "@/modules/correo/url-app";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { generarAccesoPortal } from "@/modules/portal/acceso";

type Ctx = { params: Promise<{ id: string }> };

/** Cuerpo vacío → {}; JSON roto → null (y el esquema lo rechaza con 400). */
async function leerJsonOpcional(req: Request): Promise<unknown> {
  const texto = await req.text();
  if (!texto) return {};
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

// El cuerpo es opcional: sin él (o con enviarCorreo: false) la contraseña se muestra en pantalla.
const esquema = z.object({ enviarCorreo: z.boolean().default(false) }).strict();

// POST /api/panel/clientes/:id/acceso  { enviarCorreo?: boolean }
// Sirve para "Generar acceso" y para "Restablecer acceso". Quien lo genera elige si la
// contraseña temporal se manda al correo del cliente. Si el correo sale, la respuesta NO
// la trae; si no se pidió o falló, la trae para mostrarla UNA sola vez.
export const POST = conPermiso<Ctx>(PERMISOS.GESTIONAR_ACCESO_PORTAL, async (req, ctx, usuario) => {
  const clientId = leerId((await ctx.params).id);
  const cuerpo = esquema.safeParse(await leerJsonOpcional(req));
  if (!cuerpo.success) throw new ErrorDeNegocio("Datos inválidos", 400);
  const ip = obtenerIp(req.headers);

  const { contrasenaTemporal, eraNuevo, cliente } = await generarAccesoPortal(clientId);
  const entrega = await entregarContrasena(
    contrasenaTemporal,
    cuerpo.data.enviarCorreo
      ? correoAccesoPortal({
          nombre: cliente.name,
          email: cliente.email,
          contrasena: contrasenaTemporal,
          urlLogin: `${urlDeLaApp()}/portal/login`,
          esNuevo: eraNuevo,
        })
      : null,
  );

  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: eraNuevo ? "generar_acceso_portal" : "restablecer_acceso_portal",
    target: `client:${clientId}`,
    detail: {
      correoPedido: cuerpo.data.enviarCorreo,
      correoEnviado: entrega.correoEnviado,
      ...(!entrega.correoEnviado && entrega.motivoCorreo ? { motivo: entrega.motivoCorreo } : {}),
    },
    ip,
  });
  return Response.json(entrega);
});
