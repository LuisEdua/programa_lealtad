# Fase 12: cupones de regalo e importación de `/products`

Dos opcionales del PDF:

1. **Cupones de regalo.** Desde las listas de **En riesgo** y **Cumpleaños**, el equipo envía de una vez un cupón de descuento a todos los clientes de la lista. Cada cupón se imprime en el log de Vercel.
2. **Importar `/products`.** El catálogo de productos de fakeapi.dev entra como base del catálogo de recompensas.

## Qué se hizo

### Cupones de regalo

- **Dónde está el envío.** En **En riesgo** y en **Cumpleaños**, arriba de la tabla, hay un recuadro con:
  - el selector de **descuento activo** del catálogo;
  - **"A todos los que no recibieron uno en el último mes (N)"** o **"Solo a los seleccionados en la tabla"**;
  - **"Avisar también por correo"**, si Brevo está configurado;
  - el botón **Enviar cupones**.

  En Cumpleaños se envía a la pestaña que se está viendo: próximo mes o corte del PDF.
- **Columna "Cupón de regalo (último mes)"** en las dos listas: "Enviado el AAAA-MM-DD" o "—".
- **Es excluyente.** Quien recibió un cupón de regalo en el último mes, de cualquiera de las dos listas, no recibe otro:
  - su casilla está deshabilitada;
  - "a todos" lo omite;
  - el servidor lo vuelve a revisar dentro de la transacción.

  Oprimir el botón dos veces tampoco regala dos: un candado de Postgres (`pg_advisory_xact_lock`) pone los envíos en fila.
- **Seleccionados.** Las casillas de la tabla pertenecen al formulario con el atributo HTML `form="form-cupones"`, y la casilla del encabezado marca toda la página.
  - La selección es de la página que se ve: al cambiar de página se pierde.
  - Para una lista completa está "a todos".
- **La lista la arma el servidor**, con la misma consulta de la pantalla (`listarEnRiesgo` / `listarCumpleanos`).
  - El navegador manda `{ lista, vista, rewardId, destinatarios: "todos" | [ids], enviarCorreo }`.
  - Un id seleccionado que no esté en la lista del servidor se ignora.
  - Campos de más → 400 (`.strict()`).
- **El cupón:**
  - usa el valor, la compra mínima y la vigencia de la recompensa elegida;
  - no cuesta puntos ni crea un canje;
  - no descuenta el stock de la recompensa, porque el stock es para los canjes con puntos.
- **Correo (opcional, Brevo):**
  - Plantilla `correoCuponRegalo`. El asunto cambia por lista ("¡Feliz cumpleaños!…" / "Te extrañamos…") y el correo trae el código, el descuento, el vencimiento y el enlace al portal.
  - Se envía después de guardar, de 5 en 5.
  - Un correo que falla no deshace el cupón: el cliente lo ve igual en su portal.
  - El plan gratis de Brevo permite **300 correos al día** (riesgo tiene 279). Los correos de los clientes de fakeapi.dev no son reales, así que la mayoría no llegará a nadie.
  - La ruta tiene `maxDuration = 300`.
- **Log en Vercel** (*Logs*), después de guardar:
  - una línea por cupón: `Cupón de regalo (riesgo): cliente #123 → LEAL-7Q4K-92XM, vence 2027-01-02, correo enviado`;
  - una línea de resumen;
  - el correo del cliente no va al log.
- **Dónde se ve el cupón:**
  - el cliente lo ve en el portal, en **Mis canjes → Cupones de regalo**;
  - el equipo lo ve en la ficha del cliente;
  - se aplica igual que cualquier cupón, en **Canjes → Aplicar cupón**.
- **Permiso nuevo `enviar_cupones`.**
  - Sin él, la lista muestra "Para enviar cupones de regalo, tu rol necesita el permiso…", y la API responde 403.
  - Los roles iniciales nuevos: Administrador y Gerente lo tienen.
  - En una base que ya existe, el seed se lo da al Administrador en el deploy (al Gerente hay que agregárselo en **Roles**).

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
| `src/modules/recompensas/regalos.ts` | `planearRegalos` (regla pura: todos/seleccionados, excluye el último mes), `regalosDelUltimoMes`, `enviarCuponesDeRegalo` (transacción, correos y log), `descuentosParaRegalar`, `listarCuponesDeRegalo` |
| `src/modules/recompensas/importar-productos.ts` | `puntosPorPrecio`, `productoARecompensa` (pura) e `importarProductos` |
| `src/app/api/panel/cupones/regalo/route.ts` | `POST { lista, vista?, rewardId, destinatarios, enviarCorreo? }` con permiso `enviar_cupones` |
| `src/modules/correo/plantillas.ts` | `correoCuponRegalo` |
| `src/app/api/panel/recompensas/importar/route.ts` | `POST` con `gestionar_catalogo`. Si fakeapi.dev falla, responde 502 con el motivo |
| `src/components/enviar-cupones.tsx` | Formulario de envío, casilla por fila y casilla "toda la página" |
| `src/components/cupones-regalo.tsx` | Tabla de cupones de regalo (portal y ficha) |
| `src/app/panel/recompensas/page.tsx` | Botón de importar, filtro y paginación |
| `src/modules/recompensas/canje.ts` | El cupón de un canje guarda también cliente y recompensa. `aplicarCupon` devuelve `canjeId: null` si es de regalo |

## Pruebas

385 pruebas en verde, sin base de datos ni variables de entorno. Son nuevas:

- `regalos.test.ts`:
  - a todos, con la vigencia correcta;
  - excluye a quien recibió uno en el último mes (a todos y seleccionados);
  - un seleccionado fuera de la lista se ignora;
  - ids repetidos reciben un solo cupón;
  - 300 códigos distintos con el formato del PDF.
- `plantillas.test.ts`: el correo del cupón trae código, descuento, vencimiento y enlace; el asunto cambia por lista; escapa HTML.
- `importar-productos.test.ts`:
  - el registro real se convierte en lo esperado;
  - acepta números como texto;
  - descarta fotos que no son https y registros ilegibles;
  - recorta textos largos.
- `permisos-rutas.test.ts`:
  - matriz de roles de las dos rutas nuevas;
  - el envío usa la lista del servidor; la selección y el correo viajan aparte;
  - 400 con campos de más, sin destinatarios o con una selección vacía;
  - un fallo de fakeapi.dev responde 502.

**No se probó contra Neon ni en el navegador**, porque `.env.local` apunta a producción. Para revisarlo después del deploy:

1. En **Recompensas → Importar**: 1,000 nuevos la primera vez y 0 la segunda.
2. Crea o activa un descuento.
3. En **En riesgo**, selecciona 2 o 3 clientes → **Enviar cupones**. En su fila aparece "Enviado el …" y su casilla queda deshabilitada.
4. Con "a todos", esos 2 o 3 se omiten.
5. En Vercel *Logs* busca "Cupón de regalo".

## Conceptos

- **Advisory lock** (`pg_advisory_xact_lock`): un candado con nombre que no bloquea ninguna fila. Dura hasta el final de la transacción y aquí evita que dos envíos de la misma lista se crucen.
- **`ON CONFLICT DO NOTHING` con índice único:** insertar "si no existe" sin consultar antes. Lo que ya existía se salta sin error.
