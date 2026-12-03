/**
 * Formato EXACTO de la sección 6 (nombres en español con guion bajo).
 * Funciones puras: reciben lo que ya calculan las consultas del panel.
 */
import type { DetalleCliente, FilaCumpleanos, FilaRiesgo } from "@/modules/clientes/consultas";

export function formatoCliente(c: DetalleCliente) {
  return {
    cliente_id: c.id,
    puntos: c.puntos, // ganados según la sección 4 (sin restar canjes)
    puntos_disponibles: c.puntosDisponibles, // ganados − canjeados
    nivel: c.nivel,
    gasto_12m: Number(c.gasto12m), // número en MXN, no texto
    en_riesgo: c.enRiesgo,
    dias_sin_actividad: c.diasSinActividad, // null si nunca tuvo actividad
    movimientos: c.movimientos.map((m) => ({
      fecha: m.fecha,
      tipo: m.tipo,
      referencia: m.referencia,
      puntos: m.puntos,
    })),
  };
}

export function formatoRiesgo(lista: FilaRiesgo[]) {
  return lista.map((f) => ({ cliente_id: f.id, dias_sin_actividad: f.diasSinActividad }));
}

export function formatoCumpleanos(lista: FilaCumpleanos[]) {
  return lista.map((f) => ({ cliente_id: f.id, fecha_cumpleanos: f.fechaCumpleanos }));
}
