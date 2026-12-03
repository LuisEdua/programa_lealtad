/**
 * Normalización: convierte lo que manda fakeapi.dev en filas limpias para la base.
 *
 * Funciones puras (sin red ni base de datos). Cada registro se valida por
 * separado con Zod: si uno viene roto, se descarta ese y se anota el motivo,
 * pero el resto sigue. Ver docs/inconsistencias.md.
 */
import { z } from "zod";
import { fechaDeCalendario, fechaLocalMexico, parsearFechaUtc } from "@/modules/puntos/fechas";
import { convertirAMxn } from "@/modules/puntos/moneda";

// ───────────── Piezas reutilizables ─────────────

/** Entero positivo que puede llegar como número (12) o como texto ("12"). */
const entero = z.union([
  z.number().int().positive(),
  z.string().trim().regex(/^\d+$/).transform(Number),
]);

/** Número que puede llegar como número (91.55) o como texto ("91.55"). */
const decimal = z.union([
  z.number().finite(),
  z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number),
]);

/** Estado: texto en minúsculas y sin espacios ("Delivered " → "delivered"). */
const estado = z.string().trim().toLowerCase().min(1);

/** Fecha ISO de la API → Date (asumiendo UTC si no trae zona). */
const fechaUtc = z.unknown().transform((valor, ctx) => {
  const fecha = parsearFechaUtc(valor);
  if (!fecha) {
    ctx.addIssue({ code: "custom", message: "fecha inválida" });
    return z.NEVER;
  }
  return fecha;
});

/** `user` anidado: solo nos interesa su id. */
const referenciaUsuario = z.object({ id: entero });

const dosDecimales = (n: number) => n.toFixed(2);

// ───────────── Esquemas por recurso ─────────────

const esquemaUsuario = z.object({
  id: entero,
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().min(3),
  phone: z.string().trim().nullish(),
  dob: z.unknown(),
  created_at: fechaUtc,
});

const esquemaPedido = z.object({
  id: entero,
  status: estado,
  payment_status: estado,
  total: decimal,
  user: referenciaUsuario,
  created_at: fechaUtc,
});

const esquemaPago = z.object({
  id: entero,
  amount: decimal,
  currency: z.string().trim().toUpperCase().min(1).max(3),
  status: estado,
  paid_at: z.unknown(),
  created_at: fechaUtc,
  user: referenciaUsuario,
  metadata: z.object({ order_id: entero.nullish() }).nullish(),
});

// ───────────── Tipos de salida ─────────────

export type ClienteNormalizado = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  dob: string | null;
  sourceCreatedAt: Date;
};

export type PedidoNormalizado = {
  id: number;
  clientId: number;
  status: string;
  paymentStatus: string;
  total: string;
  localDate: string;
  sourceCreatedAt: Date;
};

export type PagoNormalizado = {
  id: number;
  clientId: number;
  orderId: number | null;
  amount: string;
  currency: string;
  mxnAmount: string | null;
  status: string;
  localDate: string;
  sourcePaidAt: Date | null;
};

/** Lo que se descartó o corrigió, para guardarlo en sync_runs.summary. */
export type Reporte = {
  descartados: Record<string, number>;
  corregidos: Record<string, number>;
  ejemplos: { recurso: string; id: unknown; motivo: string }[];
};

const MAX_EJEMPLOS = 20;

function nuevoReporte(): Reporte {
  return { descartados: {}, corregidos: {}, ejemplos: [] };
}

function sumar(contador: Record<string, number>, motivo: string) {
  contador[motivo] = (contador[motivo] ?? 0) + 1;
}

function descartar(reporte: Reporte, recurso: string, crudo: unknown, motivo: string) {
  sumar(reporte.descartados, `${recurso}: ${motivo}`);
  if (reporte.ejemplos.length < MAX_EJEMPLOS) {
    const id = (crudo as { id?: unknown } | null)?.id ?? null;
    reporte.ejemplos.push({ recurso, id, motivo });
  }
}

/** Primer problema de Zod en texto corto: "total: Invalid input". */
function motivoZod(error: z.ZodError): string {
  const problema = error.issues[0];
  return problema ? `${problema.path.join(".") || "registro"} inválido` : "registro inválido";
}

// ───────────── Normalización ─────────────

export type Crudos = { users: unknown[]; orders: unknown[]; payments: unknown[] };

export function normalizarTodo(crudos: Crudos) {
  const reporte = nuevoReporte();

  // 1. Clientes. Si un id se repite (paginación inestable), gana el último.
  const clientes = new Map<number, ClienteNormalizado>();
  for (const crudo of crudos.users) {
    const r = esquemaUsuario.safeParse(crudo);
    if (!r.success) {
      descartar(reporte, "users", crudo, motivoZod(r.error));
      continue;
    }
    const u = r.data;
    const dob = fechaDeCalendario(u.dob);
    if (u.dob != null && dob === null) sumar(reporte.corregidos, "users: dob ilegible → null");
    if (clientes.has(u.id)) sumar(reporte.corregidos, "users: id repetido");
    clientes.set(u.id, {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone || null,
      dob,
      sourceCreatedAt: u.created_at,
    });
  }

  // 2. Pedidos. Solo de clientes que existen en /users.
  const pedidos = new Map<number, PedidoNormalizado>();
  for (const crudo of crudos.orders) {
    const r = esquemaPedido.safeParse(crudo);
    if (!r.success) {
      descartar(reporte, "orders", crudo, motivoZod(r.error));
      continue;
    }
    const o = r.data;
    if (!clientes.has(o.user.id)) {
      descartar(reporte, "orders", crudo, "cliente inexistente en /users");
      continue;
    }
    if (typeof (crudo as { total?: unknown }).total === "string") {
      sumar(reporte.corregidos, "orders: total como texto → número");
    }
    if (pedidos.has(o.id)) sumar(reporte.corregidos, "orders: id repetido");
    pedidos.set(o.id, {
      id: o.id,
      clientId: o.user.id,
      status: o.status,
      paymentStatus: o.payment_status,
      total: dosDecimales(o.total),
      localDate: fechaLocalMexico(o.created_at),
      sourceCreatedAt: o.created_at,
    });
  }

  // 3. Pagos. Solo de clientes que existen; el pedido se enlaza solo si existe y es del mismo cliente.
  const pagos = new Map<number, PagoNormalizado>();
  for (const crudo of crudos.payments) {
    const r = esquemaPago.safeParse(crudo);
    if (!r.success) {
      descartar(reporte, "payments", crudo, motivoZod(r.error));
      continue;
    }
    const p = r.data;
    if (!clientes.has(p.user.id)) {
      descartar(reporte, "payments", crudo, "cliente inexistente en /users");
      continue;
    }

    // Fecha del pago: paid_at, o created_at si paid_at es null.
    const pagadoEn = p.paid_at == null ? null : parsearFechaUtc(p.paid_at);
    if (p.paid_at != null && pagadoEn === null) sumar(reporte.corregidos, "payments: paid_at ilegible → created_at");
    const fecha = pagadoEn ?? p.created_at;

    let orderId = p.metadata?.order_id ?? null;
    if (orderId !== null) {
      const pedido = pedidos.get(orderId);
      if (!pedido) {
        sumar(reporte.corregidos, "payments: order_id inexistente → null");
        orderId = null;
      } else if (pedido.clientId !== p.user.id) {
        sumar(reporte.corregidos, "payments: order_id de otro cliente → null");
        orderId = null;
      }
    }

    const mxn = convertirAMxn(p.amount, p.currency);
    if (mxn === null) sumar(reporte.corregidos, `payments: moneda no soportada (${p.currency})`);
    if (pagos.has(p.id)) sumar(reporte.corregidos, "payments: id repetido");

    pagos.set(p.id, {
      id: p.id,
      clientId: p.user.id,
      orderId,
      amount: dosDecimales(p.amount),
      currency: p.currency,
      mxnAmount: mxn === null ? null : dosDecimales(mxn),
      status: p.status,
      localDate: fechaLocalMexico(fecha),
      sourcePaidAt: pagadoEn,
    });
  }

  return {
    clientes: [...clientes.values()],
    pedidos: [...pedidos.values()],
    pagos: [...pagos.values()],
    reporte,
  };
}
