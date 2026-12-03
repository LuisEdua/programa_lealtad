/**
 * Datos de todos los clientes, paginados, para la API del panel:
 * - GET /api/panel/clientes?page=N&per_page=M
 * - la respuesta de la sincronización (página 1), después de recalcular los puntos.
 *
 * El gasto es un monto: solo se incluye si el usuario tiene "ver_montos", igual que en la ficha.
 */
import type { Meta, Paginacion } from "@/lib/paginacion";
import { paginaDatosClientes } from "./consultas";

export const PAGINA_INICIAL: Paginacion = { page: 1, perPage: 100 };

export async function clientesParaApi(p: Paginacion, verMontos: boolean): Promise<{ data: object[]; meta: Meta }> {
  const { filas, meta } = await paginaDatosClientes(p);
  return {
    data: filas.map((c) => ({
      cliente_id: c.id,
      nombre: c.name,
      correo: c.email,
      telefono: c.phone,
      fecha_nacimiento: c.dob,
      nivel: c.nivel,
      puntos: c.puntos,
      puntos_disponibles: c.puntosDisponibles,
      ...(verMontos ? { gasto_12m: Number(c.gasto12m) } : {}),
      ultima_actividad: c.ultimaActividad,
      en_riesgo: c.enRiesgo,
      dias_sin_actividad: c.diasSinActividad,
      cumpleanos_proximo: c.cumpleanos,
    })),
    meta,
  };
}
