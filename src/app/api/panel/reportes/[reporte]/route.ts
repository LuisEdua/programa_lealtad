/**
 * GET /api/panel/reportes/{riesgo|cumpleanos|clientes} → archivo CSV.
 *
 * Exige "exportar_csv" Y el permiso para ver esos datos en pantalla: exportar no
 * puede dar acceso a algo que el usuario no puede ver. El gasto solo se incluye
 * con "ver_montos".
 *
 * Cumpleaños respeta la vista de la pantalla: `?vista=corte` es la ventana del PDF;
 * sin ella, de hoy al mes siguiente.
 */
import { aCsv, respuestaCsv } from "@/lib/csv";
import { registrarAuditoria } from "@/lib/auditoria";
import { ErrorDeNegocio } from "@/lib/http";
import { obtenerIp } from "@/lib/ip";
import {
  listarClientesParaReporte,
  listarCumpleanos,
  listarEnRiesgo,
  ventanaDeCumpleanos,
} from "@/modules/clientes/consultas";
import { PERMISOS, type Permiso } from "@/modules/permisos/catalogo";
import { conPermiso } from "@/modules/permisos/guardas";

const PERMISO_DE_DATOS: Record<string, Permiso> = {
  riesgo: PERMISOS.VER_LISTAS,
  cumpleanos: PERMISOS.VER_LISTAS,
  clientes: PERMISOS.BUSCAR_CLIENTE,
};

type Ctx = { params: Promise<{ reporte: string }> };

export const GET = conPermiso<Ctx>(PERMISOS.EXPORTAR_CSV, async (req, ctx, usuario) => {
  const { reporte } = await ctx.params;
  const permisoDeDatos = PERMISO_DE_DATOS[reporte];
  if (!permisoDeDatos) throw new ErrorDeNegocio("Reporte no encontrado", 404);
  if (!usuario.permisos.has(permisoDeDatos)) throw new ErrorDeNegocio("No tienes permiso para esta acción", 403);

  let contenido: string;
  let nombreArchivo = `${reporte}_2026-04-30.csv`;
  if (reporte === "riesgo") {
    const lista = await listarEnRiesgo();
    contenido = aCsv(
      ["cliente_id", "nombre", "correo", "ultima_actividad", "dias_sin_actividad"],
      lista.map((c) => [c.id, c.name, c.email, c.ultimaActividad, c.diasSinActividad]),
    );
  } else if (reporte === "cumpleanos") {
    const ventana = ventanaDeCumpleanos(new URL(req.url).searchParams.get("vista"));
    nombreArchivo = `cumpleanos_${ventana.desde}_a_${ventana.hasta}.csv`;
    const lista = await listarCumpleanos(ventana);
    contenido = aCsv(
      ["cliente_id", "nombre", "correo", "fecha_nacimiento", "fecha_cumpleanos"],
      lista.map((c) => [c.id, c.name, c.email, c.dob, c.fechaCumpleanos]),
    );
  } else {
    const verMontos = usuario.permisos.has(PERMISOS.VER_MONTOS);
    const lista = await listarClientesParaReporte();
    contenido = aCsv(
      ["cliente_id", "nombre", "correo", "nivel", "puntos", ...(verMontos ? ["gasto_12m"] : []), "ultima_actividad"],
      lista.map((c) => [
        c.id,
        c.name,
        c.email,
        c.level,
        c.points,
        ...(verMontos ? [Number(c.spend12m)] : []),
        c.lastActivityDate,
      ]),
    );
  }

  await registrarAuditoria({
    actorType: "internal",
    actorId: usuario.id,
    action: "exportar_csv",
    target: reporte,
    ip: obtenerIp(req.headers),
  });
  return respuestaCsv(nombreArchivo, contenido);
});
