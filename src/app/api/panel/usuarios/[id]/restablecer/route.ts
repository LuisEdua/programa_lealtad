import { registrarAuditoria } from "@/lib/auditoria";
import { leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { entregarContrasena } from "@/modules/correo/entregar";
import { correoContrasenaRestablecida } from "@/modules/correo/plantillas";
import { urlDeLaApp } from "@/modules/correo/url-app";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { restablecerContrasenaUsuario } from "@/modules/permisos/usuarios";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/panel/usuarios/:id/restablecer → nueva contraseña temporal, enviada al correo del usuario.
// Como al crearlo: si el correo sale, la respuesta NO la trae; si no sale, la trae para mostrarla UNA vez.
export const POST = conPermiso<Ctx>(PERMISOS.GESTIONAR_USUARIOS, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  const ip = obtenerIp(req.headers);
  const { contrasenaTemporal, usuario: destino } = await restablecerContrasenaUsuario(id, usuario, ip);

  const entrega = await entregarContrasena(
    contrasenaTemporal,
    correoContrasenaRestablecida({
      nombre: destino.name,
      email: destino.email,
      contrasena: contrasenaTemporal,
      urlLogin: `${urlDeLaApp()}/login`,
    }),
  );
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: entrega.correoEnviado ? "correo_enviado" : "correo_no_enviado",
    target: `internal_user:${id}`,
    detail: { tipo: "contrasena_restablecida", ...(entrega.correoEnviado ? {} : { motivo: entrega.motivoCorreo ?? null }) },
    ip,
  });
  return Response.json(entrega);
});
