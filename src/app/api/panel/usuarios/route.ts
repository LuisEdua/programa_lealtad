import { registrarAuditoria } from "@/lib/auditoria";
import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { entregarContrasena } from "@/modules/correo/entregar";
import { correoUsuarioNuevo } from "@/modules/correo/plantillas";
import { urlDeLaApp } from "@/modules/correo/url-app";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { crearUsuario, esquemaNuevoUsuario } from "@/modules/permisos/usuarios";

// POST /api/panel/usuarios  { email, name, roleId }
// La contraseña temporal se manda por correo (Brevo). Si el correo sale, la respuesta
// NO la trae; si no sale, la trae para mostrarla UNA sola vez en pantalla.
export const POST = conPermiso(PERMISOS.GESTIONAR_USUARIOS, async (req, _ctx, usuario) => {
  const datos = await leerCuerpo(req, esquemaNuevoUsuario);
  const ip = obtenerIp(req.headers);
  const { id, contrasenaTemporal } = await crearUsuario(datos, usuario, ip);

  const entrega = await entregarContrasena(
    contrasenaTemporal,
    correoUsuarioNuevo({
      nombre: datos.name,
      email: datos.email,
      contrasena: contrasenaTemporal,
      urlLogin: `${urlDeLaApp()}/login`,
    }),
  );
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: entrega.correoEnviado ? "correo_enviado" : "correo_no_enviado",
    target: `internal_user:${id}`,
    detail: { tipo: "usuario_nuevo", ...(entrega.correoEnviado ? {} : { motivo: entrega.motivoCorreo ?? null }) },
    ip,
  });
  return Response.json({ id, ...entrega }, { status: 201 });
});
