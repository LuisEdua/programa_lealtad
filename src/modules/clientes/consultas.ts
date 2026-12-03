/**
 * Lecturas de clientes para el panel (fase 6) y los endpoints de validación (fase 8).
 * Todo sale de la base: nunca se consulta fakeapi.dev aquí.
 *
 * Los puntos, nivel, gasto y última actividad vienen de las cachés que calcula el
 * motor (fase 5). Riesgo y cumpleaños se calculan al leer con las mismas funciones
 * puras del motor, para que haya una sola definición de cada regla.
 */
import { asc, count, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, orders, payments, pointMovements } from "@/db/schema";
import { crearMeta, desplazamiento, type Meta, type Paginacion } from "@/lib/paginacion";
import { FECHA_CORTE, hoyEnMexico } from "@/modules/puntos/fechas";
import {
  cumpleanosEnVentana,
  cumpleanosProximo,
  DIAS_CUMPLEANOS,
  evaluarRiesgo,
  NIVELES,
  sumarDias,
  sumarUnMes,
  type Nivel,
} from "@/modules/puntos/reglas";

/**
 * "Tiene al menos un pago succeeded" con la misma definición que el motor:
 * hasta el corte y en moneda soportada (mxn_amount no nulo).
 *
 * Se escribe con nombres completos ("clients"."id", alias p) a propósito: en una consulta
 * de una sola tabla Drizzle escribe las columnas sin tabla, y `${clients.id}` quedaba como
 * "id", que dentro de la subconsulta Postgres entiende como payments.id.
 */
const tienePagoExitoso = sql<boolean>`exists (
  select 1 from payments p
  where p.client_id = "clients"."id"
    and p.status = 'succeeded'
    and p.local_date <= ${FECHA_CORTE}
    and p.mxn_amount is not null
)`;

// ───────────── Resumen ─────────────

export type Resumen = {
  totalClientes: number;
  porNivel: Record<Nivel, number>;
};

/** Clientes por nivel. El top 10 es la página 1 del ranking (`listarClientes` por puntos). */
export async function obtenerResumen(): Promise<Resumen> {
  const conteos = await getDb()
    .select({ level: clients.level, total: sql<number>`count(*)::int` })
    .from(clients)
    .groupBy(clients.level);

  const porNivel = { Bronce: 0, Plata: 0, Oro: 0 } as Record<Nivel, number>;
  for (const c of conteos) if (c.level && NIVELES.includes(c.level as Nivel)) porNivel[c.level as Nivel] = c.total;
  return { totalClientes: conteos.reduce((s, c) => s + c.total, 0), porNivel };
}

// ───────────── Búsqueda ─────────────

/** Escapa los comodines de LIKE para que "50%" busque literalmente "50%". */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Condición de búsqueda por nombre, correo (sin distinguir mayúsculas) o número de cliente. */
function condicionDeBusqueda(texto: string): SQL | undefined {
  const q = texto.trim().slice(0, 100);
  if (!q) return undefined; // sin texto: todos los clientes
  const patron = `%${escaparLike(q)}%`;
  const condiciones: SQL[] = [ilike(clients.name, patron), ilike(clients.email, patron)];
  if (/^\d{1,9}$/.test(q)) condiciones.push(eq(clients.id, Number(q)));
  return or(...condiciones);
}

export type FilaClienteLista = { id: number; name: string; email: string; level: string | null; points: number };

/**
 * Una página de clientes, paginada en SQL (LIMIT/OFFSET) con su total (COUNT).
 * - orden "nombre": lista de Clientes (alfabética).
 * - orden "puntos": ranking de Inicio; su página 1 con 10 por página es el top 10 del PDF.
 * Los empates se rompen por id, así ninguna fila se repite ni se pierde entre páginas.
 */
export async function listarClientes(opciones: {
  texto?: string;
  orden: "nombre" | "puntos";
  paginacion: Paginacion;
}): Promise<{ filas: FilaClienteLista[]; meta: Meta }> {
  const db = getDb();
  const condicion = condicionDeBusqueda(opciones.texto ?? "");
  const orden =
    opciones.orden === "puntos" ? [desc(clients.points), asc(clients.id)] : [asc(clients.name), asc(clients.id)];

  const [filas, [conteo]] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name, email: clients.email, level: clients.level, points: clients.points })
      .from(clients)
      .where(condicion)
      .orderBy(...orden)
      .limit(opciones.paginacion.perPage)
      .offset(desplazamiento(opciones.paginacion)),
    db.select({ total: count() }).from(clients).where(condicion),
  ]);
  return { filas, meta: crearMeta(conteo?.total ?? 0, opciones.paginacion) };
}

export type FilaClienteCompleta = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  dob: string | null;
  nivel: Nivel;
  puntos: number;
  puntosDisponibles: number;
  gasto12m: string;
  ultimaActividad: string | null;
  enRiesgo: boolean;
  diasSinActividad: number | null;
  cumpleanos: string | null;
};

/** Puntos disponibles = suma de TODOS los movimientos del cliente (igual que en la ficha). */
const puntosDisponibles = sql<number>`(
  select coalesce(sum(m.points), 0)::int from point_movements m where m.client_id = "clients"."id"
)`;

/**
 * Una página con todos los datos de cada cliente (por id). La usan GET /api/panel/clientes
 * y la respuesta de la sincronización, justo después de recalcular los puntos.
 */
export async function paginaDatosClientes(p: Paginacion): Promise<{ filas: FilaClienteCompleta[]; meta: Meta }> {
  const db = getDb();
  const [filas, [conteo]] = await Promise.all([
    db
      .select({
        id: clients.id,
        name: clients.name,
        email: clients.email,
        phone: clients.phone,
        dob: clients.dob,
        level: clients.level,
        points: clients.points,
        spend12m: clients.spend12m,
        lastActivityDate: clients.lastActivityDate,
        tienePagoExitoso,
        puntosDisponibles,
      })
      .from(clients)
      .orderBy(asc(clients.id))
      .limit(p.perPage)
      .offset(desplazamiento(p)),
    db.select({ total: count() }).from(clients),
  ]);

  return {
    filas: filas.map((c) => {
      const riesgo = evaluarRiesgo(c.lastActivityDate, c.tienePagoExitoso);
      return {
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        dob: c.dob,
        nivel: (c.level ?? "Bronce") as Nivel,
        puntos: c.points,
        puntosDisponibles: c.puntosDisponibles,
        gasto12m: c.spend12m,
        ultimaActividad: c.lastActivityDate,
        enRiesgo: riesgo.enRiesgo,
        diasSinActividad: riesgo.diasSinActividad,
        cumpleanos: cumpleanosProximo(c.dob),
      };
    }),
    meta: crearMeta(conteo?.total ?? 0, p),
  };
}

// ───────────── Detalle ─────────────

export type MovimientoVista = { fecha: string; tipo: string; referencia: string; puntos: number };

export type DetalleCliente = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  dob: string | null;
  nivel: Nivel;
  puntos: number; // ganados (sección 4)
  puntosDisponibles: number; // ganados − canjeados (suma de TODOS los movimientos)
  gasto12m: string; // "184220.35"
  ultimaActividad: string | null;
  enRiesgo: boolean;
  diasSinActividad: number | null;
  cumpleanos: string | null; // fecha si cae en la ventana, si no null
  movimientos: MovimientoVista[]; // por fecha ascendente
};

export async function obtenerDetalleCliente(id: number): Promise<DetalleCliente | null> {
  const db = getDb();
  const [cliente] = await db
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      phone: clients.phone,
      dob: clients.dob,
      level: clients.level,
      points: clients.points,
      spend12m: clients.spend12m,
      lastActivityDate: clients.lastActivityDate,
      tienePagoExitoso,
    })
    .from(clients)
    .where(eq(clients.id, id));
  if (!cliente) return null;

  const movimientos = await db
    .select({
      fecha: pointMovements.date,
      tipo: pointMovements.type,
      referencia: pointMovements.reference,
      puntos: pointMovements.points,
    })
    .from(pointMovements)
    .where(eq(pointMovements.clientId, id))
    .orderBy(asc(pointMovements.date), asc(pointMovements.id));

  const riesgo = evaluarRiesgo(cliente.lastActivityDate, cliente.tienePagoExitoso);
  return {
    id: cliente.id,
    name: cliente.name,
    email: cliente.email,
    phone: cliente.phone,
    dob: cliente.dob,
    nivel: (cliente.level ?? "Bronce") as Nivel, // null solo antes del primer recálculo
    puntos: cliente.points,
    puntosDisponibles: movimientos.reduce((s, m) => s + m.puntos, 0),
    gasto12m: cliente.spend12m,
    ultimaActividad: cliente.lastActivityDate,
    enRiesgo: riesgo.enRiesgo,
    diasSinActividad: riesgo.diasSinActividad,
    cumpleanos: cumpleanosProximo(cliente.dob),
    movimientos,
  };
}

/** Pedidos y pagos de un cliente. Solo para quien tiene el permiso `ver_montos`. */
export async function obtenerMontosCliente(id: number) {
  const db = getDb();
  const [listaPedidos, listaPagos] = await Promise.all([
    db
      .select({
        id: orders.id,
        fecha: orders.localDate,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        total: orders.total,
      })
      .from(orders)
      .where(eq(orders.clientId, id))
      .orderBy(desc(orders.localDate), desc(orders.id)),
    db
      .select({
        id: payments.id,
        fecha: payments.localDate,
        status: payments.status,
        amount: payments.amount,
        currency: payments.currency,
        mxnAmount: payments.mxnAmount,
      })
      .from(payments)
      .where(eq(payments.clientId, id))
      .orderBy(desc(payments.localDate), desc(payments.id)),
  ]);
  return { pedidos: listaPedidos, pagos: listaPagos };
}

// ───────────── Listas ─────────────

export type FilaRiesgo = {
  id: number;
  name: string;
  email: string;
  ultimaActividad: string;
  diasSinActividad: number;
};

/** Arma la lista de riesgo (función pura): filtra con `evaluarRiesgo` y ordena. */
export function armarListaRiesgo(
  filas: { id: number; name: string; email: string; lastActivityDate: string | null; tienePagoExitoso: boolean }[],
): FilaRiesgo[] {
  const lista: FilaRiesgo[] = [];
  for (const f of filas) {
    const r = evaluarRiesgo(f.lastActivityDate, f.tienePagoExitoso);
    if (r.enRiesgo && f.lastActivityDate && r.diasSinActividad !== null) {
      lista.push({
        id: f.id,
        name: f.name,
        email: f.email,
        ultimaActividad: f.lastActivityDate,
        diasSinActividad: r.diasSinActividad,
      });
    }
  }
  // Los que llevan más tiempo sin actividad primero; empate por id.
  return lista.sort((a, b) => b.diasSinActividad - a.diasSinActividad || a.id - b.id);
}

/** Lista completa de clientes en riesgo, sin paginar. */
export async function listarEnRiesgo(): Promise<FilaRiesgo[]> {
  const filas = await getDb()
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      lastActivityDate: clients.lastActivityDate,
      tienePagoExitoso,
    })
    .from(clients)
    .where(isNotNull(clients.lastActivityDate));
  return armarListaRiesgo(filas);
}

export type FilaCumpleanos = { id: number; name: string; email: string; dob: string; fechaCumpleanos: string };

/** Rango de fechas "YYYY-MM-DD", ambas inclusive. */
export type Ventana = { desde: string; hasta: string };

/** La ventana de la sección 4 del PDF: del corte al corte + 7 días (30 abr – 7 may 2026). */
export const VENTANA_DEL_CORTE: Ventana = { desde: FECHA_CORTE, hasta: sumarDias(FECHA_CORTE, DIAS_CUMPLEANOS) };

/** Ventana del panel: de hoy (hora de México) a la misma fecha del mes siguiente. */
export function ventanaProximoMes(hoy: string = hoyEnMexico()): Ventana {
  return { desde: hoy, hasta: sumarUnMes(hoy) };
}

/**
 * Ventana elegida en el panel con `?vista=`: "corte" es la del PDF; cualquier otro
 * valor (o ninguno) es la del próximo mes.
 */
export function ventanaDeCumpleanos(vista: unknown): Ventana {
  return vista === "corte" ? VENTANA_DEL_CORTE : ventanaProximoMes();
}

/** Arma la lista de cumpleaños (función pura): filtra por la ventana y ordena por fecha y luego id. */
export function armarListaCumpleanos(
  filas: { id: number; name: string; email: string; dob: string | null }[],
  ventana: Ventana = VENTANA_DEL_CORTE,
): FilaCumpleanos[] {
  const lista: FilaCumpleanos[] = [];
  for (const f of filas) {
    const fecha = cumpleanosEnVentana(f.dob, ventana.desde, ventana.hasta);
    if (fecha && f.dob) lista.push({ id: f.id, name: f.name, email: f.email, dob: f.dob, fechaCumpleanos: fecha });
  }
  return lista.sort((a, b) => a.fechaCumpleanos.localeCompare(b.fechaCumpleanos) || a.id - b.id);
}

/**
 * Lista completa de cumpleaños en la ventana, sin paginar.
 * Por defecto la del PDF, que es la que usa la API de validación.
 */
export async function listarCumpleanos(ventana: Ventana = VENTANA_DEL_CORTE): Promise<FilaCumpleanos[]> {
  const filas = await getDb()
    .select({ id: clients.id, name: clients.name, email: clients.email, dob: clients.dob })
    .from(clients)
    .where(isNotNull(clients.dob));
  return armarListaCumpleanos(filas, ventana);
}

/** Todos los clientes con sus cachés, para el CSV de clientes. */
export async function listarClientesParaReporte() {
  return getDb()
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      level: clients.level,
      points: clients.points,
      spend12m: clients.spend12m,
      lastActivityDate: clients.lastActivityDate,
    })
    .from(clients)
    .orderBy(asc(clients.id));
}
