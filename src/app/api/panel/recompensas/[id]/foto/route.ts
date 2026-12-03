import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio, leerId } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import { PERMISOS } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";
import { subirFotoRecompensa } from "@/modules/recompensas/catalogo";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/panel/recompensas/:id/foto  (multipart/form-data, campo "foto")
// La foto va a Vercel Blob; en la base solo queda su URL.
export const POST = conPermiso<Ctx>(PERMISOS.GESTIONAR_CATALOGO, async (req, ctx, usuario) => {
  const id = leerId((await ctx.params).id);
  const form = await req.formData().catch(() => null);
  const archivo = form?.get("foto");
  if (!(archivo instanceof File)) throw new ErrorDeNegocio("Elige una foto", 400);

  const { photoUrl } = await subirFotoRecompensa(id, archivo);
  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "subir_foto_recompensa",
    target: `reward:${id}`,
    ip: obtenerIp(req.headers),
  });
  return Response.json({ photoUrl });
});
