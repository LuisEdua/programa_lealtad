# Fase 4 · Sincronización con fakeapi.dev

## Qué se hizo

- **Análisis de la fuente real** antes de programar: se descargaron completos `/users`, `/orders`,
  `/payments` y `/products` con la API key. Lo encontrado está en `docs/inconsistencias.md` (por
  ejemplo: ningún `order_id` de los pagos es válido, `orders.total` llega como texto, `paid_at` es
  null en los pagos fallidos).
- **Cliente de fakeapi.dev** con paginación (`per_page=100`), lectura de `X-RateLimit-*`, reintentos
  con espera ante 429 y backoff ante errores 5xx o de red.
- **Normalización** con Zod: convierte tipos, pasa estados a minúsculas, calcula la fecha local de
  México y el monto en MXN, descarta lo ilegible y cuenta todo lo que corrigió.
- **Guardado idempotente**: upserts por id de la fuente, en una sola transacción. Una segunda corrida
  sin cambios no escribe nada.
- **`sync_runs`**: cada corrida queda registrada con origen, quién la lanzó, duración, requests y un
  resumen. Solo puede haber una corrida en curso.
- **Dos disparadores**: Vercel Cron diario (`/api/cron/sync`, protegido con `CRON_SECRET`) y el botón
  "Sincronizar ahora" en `/panel/sincronizacion` (permiso `ejecutar_sincronizacion`).
- Dos funciones de la fase 5 adelantadas porque la sincronización ya las necesita para guardar
  `local_date` y `mxn_amount`: `fechas.ts` y `moneda.ts`.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/puntos/fechas.ts` | `FECHA_CORTE`, leer fechas UTC de la fuente y convertirlas a fecha local de México (UTC−6). |
| `src/modules/puntos/moneda.ts` | `convertirAMxn`: monto × tipo de cambio, redondeado a centavos con aritmética de enteros. |
| `src/modules/sync/cliente-fakeapi.ts` | `ClienteFakeApi`: pide páginas hasta `has_more = false`, cuenta requests y reintenta. |
| `src/modules/sync/normalizar.ts` | De JSON crudo a filas listas para la base, con el reporte de descartados y corregidos. |
| `src/modules/sync/guardar.ts` | Upserts por lotes de 500: clientes → cuentas de portal → pedidos → pagos. |
| `src/modules/sync/ejecutar.ts` | Una corrida completa: candado, descarga, normalización, guardado, cierre y bitácora. |
| `src/modules/sync/corridas.ts` | Últimas 20 corridas para la pantalla. |
| `src/app/api/cron/sync/route.ts` | Ruta del cron: `GET` con `Authorization: Bearer <CRON_SECRET>`; 401 si no coincide. |
| `src/app/api/panel/sync/route.ts` | Ruta del botón: `POST` con `conPermiso(ejecutar_sincronizacion)`. |
| `src/app/panel/sincronizacion/page.tsx` | Pantalla con las corridas y su resumen (servidor). |
| `src/app/panel/sincronizacion/boton.tsx` | Botón "Sincronizar ahora" (navegador). |
| `src/lib/secretos.ts` | `secretosIguales`: compara secretos en tiempo constante. |
| `vercel.json` | Programa el cron: `0 12 * * *` (12:00 UTC = 6:00 en México). |
| `drizzle/0001_sync_una_en_curso.sql` | Índice único parcial que impide dos corridas a la vez. |

## Cómo funciona una corrida

```
1. Marcar como failed las corridas "running" de más de 10 min (funciones que Vercel cortó).
2. INSERT en sync_runs con status 'running'  ──► si ya hay otra: 409 "Ya hay una sincronización en curso"
3. Descargar users, orders y payments en paralelo (máx. 200 s)
4. Normalizar (Zod) ──► descartados y corregidos al resumen
5. BEGIN
     upsert clients        (solo si algo cambió)
     insert portal_accounts (solo clientes nuevos)
     upsert orders
     upsert payments
   COMMIT                   ──► si algo falla, ROLLBACK: la base queda como estaba
6. UPDATE sync_runs: status success/failed, requests, duración y resumen
7. audit_log: 'sincronizar'
```

### Por qué es idempotente

Cada fila usa el **id de la fuente** como llave primaria. El upsert es:

```sql
INSERT INTO orders (...) VALUES (...)
ON CONFLICT (id) DO UPDATE SET status = excluded.status, ...
WHERE (orders.status, ...) IS DISTINCT FROM (excluded.status, ...);
```

- Si el pedido no existe, se inserta.
- Si existe y cambió, se actualiza.
- Si existe igual, **no se toca** (y no cuenta como escrito).

`IS DISTINCT FROM` es como `<>` pero trata `NULL` como un valor comparable (`NULL <> NULL` da `NULL`,
en cambio `NULL IS DISTINCT FROM NULL` da `false`).

### Por qué no puede haber dos corridas a la vez

```sql
CREATE UNIQUE INDEX sync_runs_una_en_curso ON sync_runs (status) WHERE status = 'running';
```

Es un índice único **parcial**: solo incluye las filas con `status = 'running'`. Como todas tienen el
mismo valor, solo cabe una. La segunda corrida falla al insertar (código `23505`) y la ruta responde
409. Las corridas terminadas (`success`, `failed`) quedan fuera del índice, así que pueden ser muchas.

### Límites de fakeapi.dev y de Vercel

- fakeapi.dev: 1,000 requests por hora. Una corrida usa **76** (10 + 31 + 35 páginas).
- Ante un 429 se espera lo que diga `Retry-After` o `X-RateLimit-Reset`. Si son más de 60 s, la corrida
  falla con un mensaje claro ("Límite agotado; se libera en N min") en vez de esperar más de lo que
  dura la función.
- Vercel Hobby: máximo 300 s por función. La descarga tiene 200 s; el resto queda para escribir.
- Vercel Hobby: un cron al día como máximo, y puede llegar en cualquier minuto de esa hora. Si un día no
  llega, el botón manual cubre el hueco.

## Cómo probarlo

```bash
npm test
```

Aplicar la migración nueva (una sola vez por base):

```bash
npm run db:migrate
```

Con `npm run dev` y sesión de Administrador: **Sincronización** → "Sincronizar ahora". Al terminar
aparece "Corrida #N terminada" y la tabla muestra la corrida con su resumen.

Probar el cron con `curl` (tomando el secreto de `.env.local` sin imprimirlo):

```bash
curl -i -H "Authorization: Bearer $(grep '^CRON_SECRET=' .env.local | cut -d= -f2-)" http://localhost:3000/api/cron/sync
```

Sin el encabezado debe responder 401:

```bash
curl -i http://localhost:3000/api/cron/sync
```

### Lo que ya se verificó

- **140 pruebas en verde**, `typecheck` y `build` sin errores. Nuevas en esta fase: fechas, moneda,
  cliente de fakeapi (paginación, 429 con `Retry-After`/`X-RateLimit-Reset`, backoff, timeout, 4xx sin
  reintento), normalización, `secretosIguales`, ruta del cron (401 en 4 variantes) y la matriz de
  permisos del botón.
- **Contra Neon y fakeapi.dev reales**:

  | Prueba | Resultado |
  |---|---|
  | Primera corrida (botón manual) | 200; 1,000 clientes, 3,047 pedidos, 3,475 pagos y 1,000 cuentas de portal; 76 requests |
  | Cron al mismo tiempo que la anterior | 409 "Ya hay una sincronización en curso" |
  | Cron sin secreto | 401 |
  | Segunda y tercera corrida | 0 filas escritas; los conteos no cambian (sin duplicados) |
  | Pagos con `order_id` | 0, como se esperaba según `docs/inconsistencias.md` |
  | Duración | En serie 65 y 128 s → en paralelo 24 s y 19 s |
  | `audit_log` | Una entrada `sincronizar` por corrida (`internal` con el usuario, o `system` para el cron) |
  | API key | No aparece en ninguna respuesta ni en los logs de `.next` |

## Conceptos que aparecen

- **Upsert**: insertar o, si ya existe, actualizar, en una sola consulta (`ON CONFLICT`).
- **Idempotencia**: ejecutar lo mismo dos veces deja el mismo resultado que una vez.
- **Índice único parcial**: un `UNIQUE` que solo aplica a las filas que cumplen un `WHERE`.
- **Backoff exponencial**: esperar 1 s, 2 s, 4 s, 8 s entre reintentos para no saturar un servidor que
  está fallando.
- **Rate limit**: la fuente avisa en los encabezados `X-RateLimit-Limit`, `-Remaining` y `-Reset`
  cuántas peticiones quedan y cuándo se reinicia el contador.
- **Comparación en tiempo constante**: comparar secretos sin salir en el primer carácter distinto,
  para que el tiempo de respuesta no revele cuántos caracteres se adivinaron.
- **`Promise.all`**: lanza varias promesas a la vez y espera a que terminen todas; si una falla, falla
  el conjunto.
