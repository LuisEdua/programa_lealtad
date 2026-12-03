# Fase 5 · Motor de puntos

## Qué se hizo

- **Reglas de la sección 4** como funciones puras en `src/modules/puntos/reglas.ts`: puntos por pago,
  reembolso, bono por pedido, gasto de 12 meses, nivel, riesgo y cumpleaños, todo a la fecha de corte
  2026-04-30.
- **Historial de movimientos** en `point_movements` (no solo el saldo): un `pago` por cada pago
  succeeded o refunded, un `reembolso` negativo por cada refunded, y un `bono_orden_entregada` por cada
  pedido delivered + paid.
- **Cachés por cliente** en `clients`: puntos ganados, nivel, gasto de 12 meses y fecha de última
  actividad. Las pantallas (fase 6) y los endpoints (fase 8) las leen directo.
- **Recálculo en cada sincronización**, dentro de la misma transacción, escribiendo solo diferencias.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/puntos/reglas.ts` | Las reglas. `calcularLealtad(pagos, pedidos)` devuelve movimientos, puntos, gasto, nivel y última actividad de un cliente. También `evaluarRiesgo` y `cumpleanosProximo`. |
| `src/modules/puntos/recalcular.ts` | Lee pagos y pedidos de la base, aplica las reglas a los 1,000 clientes y guarda solo lo que cambió. |
| `src/modules/puntos/reglas.test.ts` | Casos de cada regla, sobre todo sus fronteras. |
| `src/modules/puntos/recalcular.test.ts` | Conversión de montos de la base a centavos y de regreso. |
| `src/modules/sync/ejecutar.ts` | Ahora llama a `recalcularLealtad` después de `guardarDatos`, en la misma transacción. |
| `src/db/lotes.ts` | `Tx` (tipo de la transacción) y `enLotes` (lotes de 500), compartidos por sync y puntos. |

## Las reglas, una por una

| Regla | Cómo está en el código |
|---|---|
| Corte | Se ignora todo pago o pedido con `local_date > '2026-04-30'`. Las fechas `YYYY-MM-DD` se comparan como texto. |
| Puntos por pago | `succeeded` → `pago` con `floor(mxn / 10)` puntos. En centavos: `Math.floor(centavos / 1000)`. |
| Reembolso | `refunded` → `pago` +N y `reembolso` −N, mismo día y misma referencia (`pago:3220`). Neto 0. |
| Otros estados | `failed`, `disputed` o cualquier otro: nada. |
| Bono | Pedido `delivered` y `paid` → `bono_orden_entregada` +250, referencia `orden:3047`. |
| Gasto 12 meses | Suma de pagos `succeeded` con fecha > 2025-04-30 (corte − 365 días) y ≤ corte. |
| Nivel | Bronce < $150,000 ≤ Plata ≤ $400,000 < Oro. |
| Actividad | Fecha más reciente de un pago `succeeded` o de un pedido no `cancelled` (hasta el corte). |
| Riesgo | Tiene al menos un pago `succeeded` y `días(última actividad → corte) ≥ 90`. Sin actividad: días `null`. |
| Cumpleaños | Mes-día del `dob` igual al de alguno de los 8 días del 30 abr al 7 may 2026. Devuelve la fecha `2026-MM-DD`. |
| 29 de febrero | Solo coincide si la ventana tiene un 29 de febrero real. Con el corte fijo nunca entra. |

Los montos se manejan en **centavos enteros**: `$5,547.99` es `554799`. Así `0.1 + 0.2` da exactamente
`0.30` y `floor` nunca se equivoca por un `…9999`.

## Cómo funciona el recálculo

```
dentro de la transacción de la sync, después de guardar clientes, pedidos y pagos:

1. Leer clients, payments, orders y los movimientos pago/reembolso/bono ya guardados.
2. Para cada cliente: calcularLealtad(sus pagos, sus pedidos)
     → lista de movimientos que DEBERÍAN existir + cachés nuevas
3. Comparar por (tipo, referencia), la misma llave del UNIQUE:
     - calculado y no guardado      → INSERT
     - guardado y distinto          → UPDATE  (ej. cambió el monto del pago)
     - guardado y ya no calculado   → DELETE  (ej. el pago pasó de succeeded a disputed)
     - igual                        → nada
4. UPDATE de clients solo para los clientes cuyas cachés cambiaron.
```

Los movimientos `canje` y `devolucion` **no se leen ni se tocan**: los crea y los cuida el canje
(fase 7). Por eso los puntos disponibles serán "la suma de todos los movimientos del cliente", y los
puntos ganados (`clients.points`) "la suma de pago + reembolso + bono".

Las cachés se actualizan con un solo `UPDATE` por lote de 500 clientes:

```sql
UPDATE clients SET points = v.points, level = v.level, spend_12m = v.spend, last_activity_date = v.last
FROM (VALUES (1, 13490, 'Plata', 184220.35, '2026-04-18'), ...) AS v(id, points, level, spend, last)
WHERE clients.id = v.id;
```

## Cómo probarlo

```bash
npm test
```

Con `npm run dev`, correr una sincronización (botón en **Sincronización** o el `curl` del cron de la
fase 4). El resumen de la corrida ahora incluye `puntos`:

```json
"puntos": { "movimientosInsertados": 3141, "movimientosCorregidos": 0, "movimientosBorrados": 0, "clientesActualizados": 1000 }
```

En la siguiente corrida los cuatro números deben ser 0.

### Lo que ya se verificó

- **176 pruebas en verde** y `typecheck` sin errores.
- **Contra Neon con los datos reales**:

  | Prueba | Resultado |
  |---|---|
  | Primera corrida con recálculo | 3,141 movimientos creados, 1,000 clientes actualizados, 29 s en total |
  | Segunda corrida | 0 movimientos y 0 clientes cambiados |
  | Comparación con SQL escrito aparte (sin usar el código del motor) | 0 diferencias en puntos, gasto, nivel y última actividad para los 1,000 clientes |
  | Saldo de cada cliente = suma de su historial | 0 diferencias |
  | Movimientos | 2,451 `pago` (1,960 succeeded + 491 refunded), 491 `reembolso`, 199 `bono_orden_entregada` |
  | Niveles | Bronce 505 · Plata 427 · Oro 68 |
  | En riesgo / sin actividad | 279 / 7 |
  | Cumpleaños del 30 abr al 7 may | 15 |
  | Pago 2231, pagado `2026-05-01T03:19:41Z` (30 abr en México) | Da sus 13,315 puntos |
  | 15 pagos con fecha local del 1 de mayo en adelante | Ningún movimiento |

## Conceptos que aparecen

- **Función pura**: el resultado depende solo de sus argumentos; no lee la base, ni la hora, ni
  variables globales. Se prueba sin preparar nada.
- **Caché**: un dato calculado que se guarda para no recalcularlo en cada consulta. Aquí se
  recalcula en cada sincronización, que es lo único que cambia los datos de origen.
- **Diferencias ("diff")**: en lugar de borrar todo y volver a insertar, se compara lo calculado con
  lo guardado y solo se escribe lo distinto. Los `id` y `created_at` de los movimientos se conservan.
- **`UPDATE ... FROM (VALUES ...)`**: actualiza muchas filas con valores distintos en una sola consulta.
- **Centavos enteros**: los números decimales de JavaScript no representan exacto 0.1; los enteros sí.
