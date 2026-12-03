# Fase 12: cupones de regalo e importación de `/products`

Dos opcionales del PDF:

1. **Cupones de regalo.** Desde las listas de **En riesgo** y **Cumpleaños**, el equipo envía de una vez un cupón de descuento a todos los clientes de la lista. Cada cupón se imprime en el log de Vercel.
2. **Importar `/products`.** El catálogo de productos de fakeapi.dev entra como base del catálogo de recompensas.

## Qué se hizo

### Cupones de regalo

- En **En riesgo** y en **Cumpleaños** aparece "Cupón de regalo [selector] → Enviar a los N". El selector lista las recompensas de **descuento activas**.
  - En Cumpleaños se envía a la pestaña que se está viendo: próximo mes o corte del PDF.
- **La lista la arma el servidor**, con la misma consulta de la pantalla (`listarEnRiesgo` / `listarCumpleanos`).
  - El navegador solo manda `{ lista, vista, rewardId }`.
  - Un cuerpo con `clientIds` se rechaza con 400 (esquema `.strict()`).
- **El cupón:**
  - usa el valor, la compra mínima y la vigencia de la recompensa elegida;
  - no cuesta puntos ni crea un canje;
  - no descuenta el stock de la recompensa, porque el stock es para los canjes con puntos.
- **No se duplica.** Quien ya tiene un cupón de regalo vigente de esa misma lista se omite, así que oprimir el botón dos veces no regala dos.
  - Para que dos envíos simultáneos no se crucen, la transacción toma un candado de Postgres (`pg_advisory_xact_lock`) por lista.
- **Log en Vercel** (*Logs*), después de guardar:
  - una línea por cupón: `Cupón de regalo (riesgo): cliente #123 → LEAL-7Q4K-92XM, vence 2027-01-02`;
  - una línea de resumen;
  - el correo del cliente no va al log.
- **Dónde se ve:**
  - el cliente lo ve en el portal, en **Mis canjes → Cupones de regalo**;
  - el equipo lo ve en la ficha del cliente;
  - se aplica igual que cualquier cupón, en **Canjes → Aplicar cupón**.
- **Permiso nuevo `enviar_cupones`.**
  - Los roles iniciales nuevos: Administrador y Gerente lo tienen.
  - En una base que ya existe, el seed se lo da solo al Administrador (al Gerente hay que agregárselo en **Roles**). El seed no cambia roles existentes, para no pisar lo que editó el administrador.
- **No se envía correo.** Los correos de los clientes de fakeapi.dev no son reales, y el plan gratis de Brevo permite 300 correos al día (la lista de riesgo tiene 279).

### Importar `/products`

- En **Recompensas** aparece el botón **Importar productos de fakeapi.dev**. Descarga las 10 páginas (con la API key, solo en el servidor) y agrega las que falten.
- Respuesta real revisada el 2026-12-03:

  | Dato | Valor |
  |---|---|
  | Productos | 1,000, ids únicos, ningún campo nulo |
  | `price` | Número de 2.29 a 4,967.91, sin moneda |
  | `stock` | Número de 0 a 500 |
  | `thumbnail` | Siempre `https://picsum.photos/...` |

- **Cómo se convierte cada producto:**

  | Campo de la recompensa | Valor |
  |---|---|
  | Tipo | `product` |
  | Nombre | `title` |
  | Descripción | `description` |
  | Foto | `thumbnail` (solo si es https) |
  | Stock | El del producto |
  | Nivel mínimo | Bronce |
  | Límite por cliente | Ninguno |
  | **Puntos** | **1 punto por cada peso del precio**: `ceil(precio × 18.50)` |
  | `source_product_id` | El `id` del producto |
  | **Activa** | **No** |

  - **Puntos.** Se gana 1 punto por cada 10 MXN pagados, así que un producto cuesta lo que se gana gastando 10 veces su precio: regresa el 10 % de lo gastado.
  - **El precio no trae moneda.** Se toma como USD, la moneda más común en `/payments`.
  - **Entra inactiva.** El portal no se llena de golpe con 1,000 productos: el equipo revisa, ajusta y activa los que quiera ofrecer.
- **Volver a importar** solo agrega productos nuevos. `source_product_id` ahora es único y lo que ya existe no se toca (puntos, stock, activa).
- **Pantalla de Recompensas:**
  - paginada de 25 en 25;
  - con filtro Todas / Activas / Inactivas, porque el catálogo pasa de unas cuantas recompensas a más de mil.

## Cambio de esquema (migración `0004_cupones_regalo_y_productos.sql`)

| Tabla | Cambio |
|---|---|
| `coupons` | `redemption_id` ahora puede ser null (los de regalo no tienen canje) |
| `coupons` | Nuevas `client_id` y `reward_id` (NOT NULL, FK) y `origin` (`canje` \| `riesgo` \| `cumpleanos`, default `canje`) |
| `coupons` | CHECK `(origin = 'canje') = (redemption_id is not null)` e índice por `client_id` |
| `rewards` | Índice único en `source_product_id` |

**La migración se escribió a mano.** La base de producción ya tiene cupones: un `ADD COLUMN ... NOT NULL` directo fallaría. Por eso hace tres pasos:

1. agrega las columnas sin NOT NULL;
2. las llena desde el canje de cada cupón;
3. las vuelve obligatorias.

**Se probó en un Postgres local y desechable**, no en Neon (la base de `.env.local` es la de producción):

- se aplicaron 0000–0003, se insertó un cupón de canje y se aplicó la 0004;
- el cupón quedó con su cliente, su recompensa y `origin = canje`;
- un cupón de regalo entra;
- un regalo con canje, un canje sin canje y un origen inventado los rechaza el CHECK;
- un producto importado dos veces queda una sola vez.

Se aplica sola en el siguiente deploy (`preparar-despliegue.ts`). `drizzle-kit generate` después ya no ve diferencias.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/modules/recompensas/regalos.ts` | `planearRegalos` (regla pura), `enviarCuponesDeRegalo` (transacción + log), `descuentosParaRegalar`, `listarCuponesDeRegalo` |
| `src/modules/recompensas/importar-productos.ts` | `puntosPorPrecio`, `productoARecompensa` (pura) e `importarProductos` |
| `src/app/api/panel/cupones/regalo/route.ts` | `POST { lista, vista?, rewardId }` con permiso `enviar_cupones` |
| `src/app/api/panel/recompensas/importar/route.ts` | `POST` con `gestionar_catalogo`. Si fakeapi.dev falla, responde 502 con el motivo |
| `src/components/enviar-cupones.tsx` | Selector y botón en las listas |
| `src/components/cupones-regalo.tsx` | Tabla de cupones de regalo (portal y ficha) |
| `src/app/panel/recompensas/page.tsx` | Botón de importar, filtro y paginación |
| `src/modules/recompensas/canje.ts` | El cupón de un canje guarda también cliente y recompensa. `aplicarCupon` devuelve `canjeId: null` si es de regalo |

## Pruebas

383 pruebas en verde, sin base de datos ni variables de entorno. Son nuevas:

- `regalos.test.ts`:
  - un cupón por cliente con la vigencia correcta;
  - omite a quien ya tiene uno;
  - ids repetidos reciben un solo cupón;
  - 300 códigos distintos con el formato del PDF.
- `importar-productos.test.ts`:
  - el registro real se convierte en lo esperado;
  - acepta números como texto;
  - descarta fotos que no son https y registros ilegibles;
  - recorta textos largos.
- `permisos-rutas.test.ts`:
  - matriz de roles de las dos rutas nuevas;
  - el envío usa la lista del servidor y rechaza `clientIds` en el cuerpo;
  - un fallo de fakeapi.dev responde 502.

**No se probó contra Neon ni en el navegador**, porque `.env.local` apunta a producción. Para revisarlo después del deploy:

1. En **Recompensas → Importar**: 1,000 nuevos la primera vez y 0 la segunda.
2. Crea o activa un descuento.
3. En **En riesgo → Enviar**: 279 cupones; un segundo envío omite a los 279.
4. En Vercel *Logs* busca "Cupón de regalo".

## Conceptos

- **Advisory lock** (`pg_advisory_xact_lock`): un candado con nombre que no bloquea ninguna fila. Dura hasta el final de la transacción y aquí evita que dos envíos de la misma lista se crucen.
- **`ON CONFLICT DO NOTHING` con índice único:** insertar "si no existe" sin consultar antes. Lo que ya existía se salta sin error.
