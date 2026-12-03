# Inconsistencias de la fuente (fakeapi.dev)

Reporte de lo que se encontró en respuestas **reales** de `https://fakeapi.dev/api/v1`, y cómo lo
maneja la sincronización. Descarga completa del 2026-12-02 con API key: 86 requests,
`per_page=100`.

| Recurso | Registros | Páginas | ms por página (aprox.) |
|---|---|---|---|
| `/users` | 1,000 | 10 | 840 |
| `/orders` | 3,047 | 31 | 590 |
| `/payments` | 3,475 | 35 | 990 |
| `/products` | 1,000 | 10 | 970 |

Los datos son estables entre llamadas: el registro `payments.id = 3220` se vio igual sin key (fase 1)
y con key (fase 4).

## Lo que se encontró

| # | Recurso | Qué se vio | Cuántos | Cómo se maneja |
|---|---|---|---|---|
| 1 | `/payments` | `metadata.order_id` apunta a pedidos que **no existen** (valores de 1007 a 9998; los pedidos van de 1 a 3047). | 2,715 de 3,475 | `payments.order_id = null`. Ninguna regla de puntos usa este campo. |
| 2 | `/payments` | Cuando `metadata.order_id` sí existe, el pedido es **de otro cliente** (`orders.user.id ≠ payments.user.id`). | 760 de 760 | También `null`: guardar el vínculo sería falso. Se cuenta en el resumen de la corrida. |
| 3 | `/orders` vs `/payments` | **Tipos mezclados en montos**: `orders.total` llega como texto (`"91.55"`); `payments.amount` como número, a veces entero (`41` registros) y a veces decimal. | todos | Se aceptan número o texto numérico y se convierten a número (Zod). |
| 4 | `/payments` | `paid_at = null`. Coincide exactamente con los pagos `failed`. | 485 | La fecha del pago es `created_at` cuando `paid_at` es null (regla del PDF). |
| 5 | `/orders`, `/payments` | Fechas **posteriores al corte** (hora de México). | 10 pedidos, 15 pagos | Se guardan con su `local_date`; las reglas de puntos las ignoran. |
| 6 | `/orders`, `/payments` | Fechas del **1 de mayo en UTC que en México siguen siendo 30 de abril** (ej. `2026-05-01T05:28:14+00:00` → 2026-04-30 23:28 en UTC−6). | 2 pedidos, 2 pagos | Cuentan dentro del corte. Verificado en la fase 5: el pago 2231 (`2026-05-01T03:19:41Z`) da sus puntos. |
| 7 | `/users` | Clientes **creados después del corte** (`created_at` hasta 2026-05-02). | algunos | Se guardan. El PDF solo pide ignorar pagos y pedidos posteriores al corte. |
| 8 | `/users` | `dob` trae hora (`"1980-06-06T00:00:00.000000Z"`). | 1,000 | Se toman los primeros 10 caracteres, sin convertir zona (regla del PDF). |
| 9 | `/orders` | No trae moneda; `total` no dice en qué moneda está. | 3,047 | `orders.currency = null`. El gasto se calcula con pagos, no con pedidos. |
| 10 | `/payments` | Cinco monedas: USD 1,502 · AUD 514 · CAD 504 · EUR 481 · GBP 474. Ninguna fuera de la lista. | — | Una moneda fuera de la lista se guarda con `mxn_amount = null` y no da puntos. |
| 11 | `/orders`, `/payments` | `user` viene como objeto anidado (`user.id`, `user.name`, `user.email`); no hay `user_id` plano. | todos | Se lee `user.id`. Si falta o no es un número, el registro se descarta con motivo. |

## Lo que se revisó y estaba bien (hoy)

- Ids enteros y sin duplicados en los cuatro recursos; ninguna página repitió registros.
- Ningún pedido ni pago de un cliente que no exista en `/users`.
- Estados en minúsculas y dentro de lo documentado: pedidos `pending/processing/shipped/delivered/cancelled`;
  `payment_status` `paid/pending/failed`; pagos `succeeded/failed/refunded/disputed`.
- `status` de los pagos coincide con sus banderas (`refunded = true` ⇔ `refunded`, `disputed = true` ⇔ `disputed`).
- Montos positivos y con máximo 2 decimales.
- Ningún `dob` es 29 de febrero (la regla se cubre igual con pruebas en la fase 5).

Aunque hoy estén limpios, la normalización **no asume** nada de esto: acepta ids y montos como texto,
pasa estados a minúsculas sin espacios, valida fechas y descarta (con motivo) lo que no se pueda leer.
Cada corrida guarda en `sync_runs.summary` cuántos registros se descartaron o se corrigieron y por qué.
