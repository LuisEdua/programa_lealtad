# 00 · Entendimiento de la prueba

Resumen de lo que entendí antes de escribir código. La fuente de verdad es
`docs/referencia/Prueba_tecnica_programa_lealtadDIC.pdf`.

## Qué hay que construir

Un sistema de lealtad para una tienda en línea, desplegado en Vercel (plan Hobby, costo $0):

1. **Sincroniza** clientes, pedidos y pagos desde `fakeapi.dev` (solo lectura) hacia nuestra base Postgres.
   Corre una vez al día con Vercel Cron y también con un botón manual (solo con permiso).
2. **Calcula** puntos, nivel, gasto de 12 meses, clientes en riesgo y cumpleaños próximos a la
   **fecha de corte 2026-04-30**, guardando un **historial de movimientos** (no solo el saldo).
3. **Panel interno** con login, usuarios, roles editables y permisos validados en el servidor (403).
4. **Portal del cliente**: ve sus puntos, nivel, historial, catálogo, canjes y cupones; canjea puntos.
5. **Endpoints de validación** `/api/fidelizacion/*` con token Bearer y CORS, con formato exacto.

Dos tipos de cuenta totalmente separados:

| Tipo | Tabla | Cómo entra | Qué puede hacer |
|---|---|---|---|
| Equipo interno | `internal_users` | correo + contraseña | lo que digan los permisos de su rol |
| Cliente | `portal_accounts` | correo + contraseña temporal generada desde el panel | ver y canjear **solo lo suyo** |

Además existe un tercer "actor": el **evaluador**, que llama a los endpoints con un token de API.

## Modelo de datos (de `modelo_datos.png`)

- Acceso: `internal_users`, `roles`, `role_permissions` (los permisos son una lista en el código), `sessions`, `login_attempts`,
  `api_tokens`, `audit_log`.
- Datos de la fuente: `clients`, `orders`, `payments` (el `id` es el mismo que en fakeapi.dev).
- Lealtad: `point_movements` (historial con `UNIQUE (type, reference)`), `sync_runs`.
- Recompensas: `rewards`, `redemptions`, `coupons`, `portal_accounts`.

`clients` guarda cachés calculadas (`level`, `points`, `spend_12m`, `last_activity_date`) que se
recalculan después de cada sincronización.

## Reglas de negocio (resumen)

- Fechas UTC → hora de México con **UTC−6 fijo**; se usa la fecha local. Se ignora lo posterior al corte
  y lo de clientes que no existan en `/users`.
- MXN = monto × tipo de cambio (USD 18.50, EUR 20.00, GBP 23.50, CAD 13.50, AUD 12.00), a centavos.
  Otra moneda → se ignora.
- Pago `succeeded` → `floor(mxn / 10)` puntos. `refunded` → los puntos y luego el mismo negativo.
  Fecha = `paid_at` o `created_at`.
- Pedido `delivered` + `paid` → +250 puntos, fecha `created_at`.
- Gasto 12m: pagos `succeeded` con fecha en (2025-04-30, 2026-04-30].
- Nivel: Bronce < 150,000 ≤ Plata ≤ 400,000 < Oro.
- Riesgo: al menos un pago `succeeded` y ≥ 90 días sin actividad.
- Cumpleaños: mes-día del `dob` entre 04-30 y 05-07 inclusive.
- Disponibles = ganados − canjeados (canje cancelado devuelve; cupón vencido no).

## Supuestos

1. "Moneda MXN" en un pago: el PDF solo lista USD, EUR, GBP, CAD y AUD. Supongo que **MXN no aparece**
   en la lista y por lo tanto se ignoraría. **Lo verifico con datos reales en la fase 4** antes de decidir
   (ver ambigüedad A1).
2. El `id` de cada recurso de fakeapi.dev es estable y sirve como llave primaria en nuestras tablas.
3. Los puntos y el nivel se calculan solo con datos hasta el corte; los canjes del portal pueden tener
   fecha real (posterior al corte), como en el ejemplo del PDF (`"2026-10-22"`, tipo `canje`).
4. Los niveles se evalúan con el gasto de 12 meses al corte; no cambian con los canjes.
5. Vercel Hobby limita la duración de funciones (se confirma el valor vigente en la fase 4); la
   sincronización se diseña para terminar dentro de ese límite o procesar por lotes.

## Ambigüedades encontradas

| # | Ambigüedad | Decisión tomada (ver `DECISIONES.md`) |
|---|---|---|
| A1 | ¿Pagos en MXN? La lista de tipos de cambio no incluye MXN. | Pendiente de verificar con datos reales (fase 4). Por ahora, regla literal: se ignora. |
| A2 | El prompt pide que el esquema coincida con `schema.dbml`, pero solo existe la imagen `Prueba Tecnica.png`. | Resuelto en la fase 1: la imagen se transcribió a `docs/schema.dbml`, que ahora es la fuente. |
| A3 | 29 de febrero en cumpleaños. | Se decide en la fase 5 y se documenta (ventana 04-30 a 05-07 nunca incluye 02-29). |
| A4 | Nombres de estados: el PDF usa `pendiente/entregado/cancelado` y `vigente/usado/vencido/cancelado`; el prompt usa `pending/delivered/cancelled` y `coupon_issued/used/expired/cancelled`. | En base y código, inglés (como el prompt); en pantalla, español. |
| A5 | El tipo del movimiento de reembolso: el PDF usa `reembolso`; los demás: `pago`, `bono_orden_entregada`, `canje`, `devolucion`. | Se usan exactamente esos valores en `point_movements.type`. |
| A6 | Driver de Postgres: Neon ofrece un driver HTTP (sin transacciones interactivas) y uno WebSocket (`Pool`). | Se usa `Pool` (WebSocket) porque el canje necesita transacciones reales. |
| A7 | "Días entre la última actividad y el corte": ¿incluye ambos extremos? | Diferencia simple de fechas: corte − última actividad (mismo día = 0). |
| A8 | Pedido cuyo pago está `refunded` pero el pedido dice `delivered` + `paid`. | Se aplica la regla literal del bono (solo mira el pedido). |
