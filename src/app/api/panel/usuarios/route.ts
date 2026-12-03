import { leerCuerpo } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { crearUsuario, esquemaNuevoUsuario } from "@/modules/permisos/usuarios";

// POST /api/panel/usuarios  { email, name, roleId }
// Responde la contraseña temporal UNA sola vez.
export const POST = conPermiso(PERMISOS.GESTIONAR_USUARIOS, async (req, _ctx, usuario) => {
  const datos = await leerCuerpo(req, esquemaNuevoUsuario);
  const creado = await crearUsuario(datos, usuario, obtenerIp(req.headers));
  return Response.json(creado, { status: 201 });
});
