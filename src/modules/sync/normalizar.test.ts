import { describe, expect, it } from "vitest";
import { normalizarTodo } from "./normalizar";

// Registros con la forma real de fakeapi.dev (recortados a los campos que usamos).
const usuario = (id: unknown, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Cliente ${id}`,
  email: `C${id}@Example.com`,
  phone: "555",
  dob: "1980-06-06T00:00:00.000000Z",
  created_at: "2024-09-24T22:26:50+00:00",
  ...extra,
});
const pedido = (id: unknown, userId: unknown, extra: Record<string, unknown> = {}) => ({
  id,
  status: "delivered",
  payment_status: "paid",
  total: "91.55",
  user: { id: userId, name: "x", email: "x" },
  created_at: "2026-04-02T12:00:00+00:00",
  ...extra,
});
const pago = (id: unknown, userId: unknown, extra: Record<string, unknown> = {}) => ({
  id,
  amount: 100,
  currency: "USD",
  status: "succeeded",
  paid_at: "2026-03-10T18:00:00+00:00",
  created_at: "2026-03-10T18:00:00+00:00",
  user: { id: userId },
  metadata: { order_id: null },
  ...extra,
});

describe("normalizarTodo", () => {
  it("convierte tipos mezclados: ids y montos como texto, estados con mayúsculas", () => {
    const r = normalizarTodo({
      users: [usuario("7")],
      orders: [pedido("30", "7", { status: " Delivered ", total: "1,5" }), pedido(31, 7, { total: 12 })],
      payments: [pago(5, "7", { amount: "10.05", currency: "usd", status: "SUCCEEDED" })],
    });
    expect(r.clientes[0]).toMatchObject({ id: 7, email: "c7@example.com", dob: "1980-06-06" });
    // "1,5" no es un número válido: ese pedido se descarta con motivo.
    expect(r.pedidos).toEqual([expect.objectContaining({ id: 31, total: "12.00", status: "delivered" })]);
    expect(r.reporte.descartados["orders: total inválido"]).toBe(1);
    expect(r.pagos[0]).toMatchObject({ id: 5, amount: "10.05", currency: "USD", mxnAmount: "185.93", status: "succeeded" });
  });

  it("usa la fecha local de México (UTC−6) y created_at si paid_at es null", () => {
    const r = normalizarTodo({
      users: [usuario(1)],
      orders: [pedido(1, 1, { created_at: "2026-05-01T05:28:14+00:00" })],
      payments: [pago(1, 1, { paid_at: null, created_at: "2026-05-01T03:19:41+00:00" })],
    });
    expect(r.pedidos[0]!.localDate).toBe("2026-04-30");
    expect(r.pagos[0]).toMatchObject({ localDate: "2026-04-30", sourcePaidAt: null });
  });

  it("descarta pedidos y pagos de clientes que no existen en /users", () => {
    const r = normalizarTodo({ users: [usuario(1)], orders: [pedido(1, 999)], payments: [pago(1, 999)] });
    expect(r.pedidos).toHaveLength(0);
    expect(r.pagos).toHaveLength(0);
    expect(r.reporte.descartados).toMatchObject({
      "orders: cliente inexistente en /users": 1,
      "payments: cliente inexistente en /users": 1,
    });
  });

  it("solo enlaza order_id si el pedido existe y es del mismo cliente", () => {
    const r = normalizarTodo({
      users: [usuario(1), usuario(2)],
      orders: [pedido(10, 1), pedido(20, 2)],
      payments: [
        pago(1, 1, { metadata: { order_id: 10 } }), // correcto
        pago(2, 1, { metadata: { order_id: 4243 } }), // no existe
        pago(3, 1, { metadata: { order_id: 20 } }), // es de otro cliente
      ],
    });
    expect(r.pagos.map((p) => p.orderId)).toEqual([10, null, null]);
    expect(r.reporte.corregidos).toMatchObject({
      "payments: order_id inexistente → null": 1,
      "payments: order_id de otro cliente → null": 1,
    });
  });

  it("guarda pagos en moneda no soportada con mxn null y lo reporta", () => {
    const r = normalizarTodo({ users: [usuario(1)], orders: [], payments: [pago(1, 1, { currency: "MXN" })] });
    expect(r.pagos[0]!.mxnAmount).toBeNull();
    expect(r.reporte.corregidos["payments: moneda no soportada (MXN)"]).toBe(1);
  });

  it("descarta registros rotos sin detener el resto", () => {
    const r = normalizarTodo({
      users: [usuario(1), { id: "abc" }, usuario(2, { created_at: "ayer" })],
      orders: [pedido(1, 1, { user: null })],
      payments: [pago(1, 1, { created_at: undefined })],
    });
    expect(r.clientes.map((c) => c.id)).toEqual([1]);
    expect(r.pedidos).toHaveLength(0);
    expect(r.pagos).toHaveLength(0);
    expect(Object.values(r.reporte.descartados).reduce((a, b) => a + b, 0)).toBe(4);
    expect(r.reporte.ejemplos[0]).toEqual({ recurso: "users", id: "abc", motivo: "id inválido" });
  });

  it("un id repetido en dos páginas no se duplica", () => {
    const r = normalizarTodo({ users: [usuario(1), usuario(1, { name: "Nuevo" })], orders: [], payments: [] });
    expect(r.clientes).toEqual([expect.objectContaining({ id: 1, name: "Nuevo" })]);
    expect(r.reporte.corregidos["users: id repetido"]).toBe(1);
  });

  it("un dob ilegible queda en null", () => {
    const r = normalizarTodo({ users: [usuario(1, { dob: "06/06/1980" })], orders: [], payments: [] });
    expect(r.clientes[0]!.dob).toBeNull();
  });
});
