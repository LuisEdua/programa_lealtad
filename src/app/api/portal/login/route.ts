import { obtenerIp } from "@/lib/ip";
import { esquemaLogin } from "@/modules/auth/login-interno";
import { origenPermitido } from "@/modules/permisos/guardas";
import { iniciarSesionPortal } from "@/modules/portal/login-portal";

// POST /api/portal/login  { email, password }  → cookie sesion_portal
export async function POST(req: Request) {
  if (!origenPermitido(req)) return Response.json({ error: "Origen no permitido" }, { status: 403 });

  const datos = esquemaLogin.safeParse(await req.json().catch(() => null));
  if (!datos.success) {
    return Response.json({ error: "Escribe un correo y una contraseña válidos" }, { status: 400 });
  }

  const resultado = await iniciarSesionPortal(datos.data.email, datos.data.password, obtenerIp(req.headers));
  if (resultado.ok) return Response.json({ ok: true, debeCambiar: resultado.debeCambiar });
  if (resultado.motivo === "bloqueado") {
    return Response.json(
      { error: "Demasiados intentos fallidos. Intenta de nuevo más tarde.", bloqueadoHasta: resultado.hasta.toISOString() },
      { status: 429 },
    );
  }
  return Response.json({ error: "Correo o contraseña incorrectos" }, { status: 401 });
}
