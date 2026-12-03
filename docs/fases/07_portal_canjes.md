# Fase 7 · Catálogo, portal y canjes

## Qué se hizo

- **Catálogo de recompensas** en el panel (`gestionar_catalogo`): productos y descuentos, con foto en
  Vercel Blob, stock, nivel mínimo, límite por cliente y activo/inactivo.
- **Acceso al portal** desde la ficha del cliente (`gestionar_acceso_portal`): "Generar acceso" y
  "Restablecer acceso" crean una contraseña temporal aleatoria, mostrada una sola vez.
- **Portal del cliente** (`/portal`): login con su correo, cambio obligatorio de contraseña en el primer
  ingreso, puntos disponibles, nivel y cuánto le falta para el siguiente, historial, catálogo con el
  motivo por el que no puede canjear algo, sus canjes y sus cupones.
- **Canje todo o nada**: descuenta stock, registra el movimiento `canje` negativo y crea el canje o el
  cupón en una sola transacción, con bloqueos para que dos canjes simultáneos no rompan el stock ni el
  saldo.
- **Gestión de canjes** en el panel (`gestionar_canjes`): entregar, cancelar (devuelve stock y puntos
  con un movimiento `devolucion`) y aplicar cupón por código.
- **Cupones vencidos**: la sincronización diaria los marca como `expired`; al leer ya se tratan como
  vencidos aunque el cron no haya corrido.
- **Vercel Blob público**: el primer almacén era privado y la subida fallaba (500). Se creó uno con
  acceso público (son fotos de catálogo, nada sensible) y no hubo que cambiar código.
- **Cambio de esquema**: se quitaron `portal_accounts.failed_attempts` y `locked_until` (migración
  `0002`). El bloqueo del portal usa `login_attempts`, como el panel.

## Qué archivo hace qué

| Archivo | Para qué sirve |
|---|---|
| `src/modules/recompensas/reglas-canje.ts` | Reglas puras: `motivoParaNoCanjear`, `motivoParaNoCancelar`, `generarCodigoCupon`, `venceEl`, `estadoCupon`. |
| `src/modules/recompensas/canje.ts` | `canjear`, `cancelarCanje`, `entregarCanje`, `aplicarCupon`, `vencerCupones` y `listarCanjes`. Todas las escrituras en transacción. |
| `src/modules/recompensas/catalogo.ts` | Validación con Zod, alta y edición, subida de foto a Blob y catálogo del portal con el motivo de cada recompensa. |
| `src/modules/portal/acceso.ts` | Generar o restablecer el acceso (contraseña temporal, hash, sesiones cerradas). |
| `src/modules/portal/login-portal.ts` | Login del cliente con bloqueo por intentos. |
| `src/modules/portal/cliente-actual.ts` | El cliente de la sesión: la única fuente del `clientId` en el portal. |
| `src/modules/portal/guardas.ts` | `requerirCliente` (páginas) y `conCliente` (API): 401, 403 y CSRF. |
| `src/app/portal/**` | Páginas del portal: login, cambiar contraseña, inicio, recompensas y mis canjes. |
| `src/app/api/portal/**` | `login`, `logout`, `cambiar-contrasena`, `canjes` (POST `{ rewardId }`). |
| `src/app/panel/recompensas/` | Catálogo en el panel (lista y formulario de alta/edición con foto). |
| `src/app/panel/canjes/` | Canjes: aplicar cupón, entregar y cancelar. |
| `src/app/panel/clientes/[id]/acceso-portal.tsx` | Botón Generar/Restablecer acceso en la ficha. |
| `src/app/api/panel/{recompensas,canjes,cupones,clientes/[id]/acceso}/**` | Rutas del panel, cada una con su permiso. |
| `src/modules/puntos/reglas.ts` | Nueva: `faltaParaSiguienteNivel`. |
| `src/modules/puntos/fechas.ts` | Nueva: `hoyEnMexico` (solo para canjes y cupones). |

## Cómo funciona el canje (y por qué no se rompe con dos a la vez)

```
BEGIN
  SELECT id FROM portal_accounts WHERE client_id = $cliente FOR UPDATE   -- 1. bloquea al cliente
  SELECT * FROM rewards WHERE id = $recompensa FOR UPDATE                 -- 2. bloquea la recompensa
  disponibles = SUM(point_movements.points) del cliente
  motivoParaNoCanjear(...)  → si hay motivo: ROLLBACK y 409 con el mensaje
  UPDATE rewards SET stock = stock - 1          (si el stock no es ilimitado)
  INSERT redemptions (pending | coupon_issued)
  INSERT point_movements ('canje', 'canje:<id>', -puntos)
  INSERT coupons (LEAL-XXXX-XXXX, vence hoy + vigencia)   (solo descuentos)
COMMIT
```

- Si **dos clientes** piden la última unidad, el segundo espera en el paso 2. Cuando continúa, el
  primero ya dejó el stock en 0, y la regla responde "Esta recompensa está agotada."
- Si **el mismo cliente** canjea dos veces a la vez, el segundo espera en el paso 1. Cuando continúa,
  el saldo ya tiene descontado el primer canje.
- El orden de los bloqueos (cliente y luego recompensa) es el mismo en `cancelarCanje`, así dos
  transacciones nunca se esperan en círculo (deadlock).
- Como red de seguridad, la base tiene `CHECK (stock >= 0)`.

**Puntos disponibles** = suma de todos los movimientos del cliente (pago + reembolso + bono − canje +
devolución). No hay una columna de saldo que se pueda desincronizar.

## Estados

| Canje | Significado | Siguiente |
|---|---|---|
| `pending` | Producto pendiente de entrega | `delivered` o `cancelled` |
| `coupon_issued` | Descuento: se emitió un cupón | `cancelled` (solo si el cupón está vigente) |

| Cupón | Significado |
|---|---|
| `active` | Vigente (vale hasta su fecha de vencimiento inclusive) |
| `used` | Aplicado por el equipo |
| `expired` | Venció sin usarse: **no devuelve puntos** |
| `cancelled` | Se canceló el canje: los puntos se devolvieron |

## Cómo probarlo

```bash
npm test
```

Aplicar la migración nueva (una vez por base):

```bash
npm run db:migrate
```

Con `npm run dev`, como Administrador:

1. **Recompensas** → "Nueva recompensa": un producto con stock 1 y un descuento del 10%.
2. **Clientes** → abrir una ficha → "Generar acceso" → copiar la contraseña temporal.
3. En una ventana privada, `/portal/login` con el correo del cliente y la temporal → pide crear
   contraseña → **Recompensas** → canjear el descuento → aparece el código del cupón.
4. En el panel, **Canjes** → aplicar el código → queda "Usado".

### Lo que ya se verificó

- **262 pruebas en verde** y `typecheck` sin errores. Nuevas en esta fase: reglas del canje, cupones,
  nivel siguiente, esquema del catálogo, detección de imágenes, matriz de permisos de las 7 rutas
  nuevas del panel y rutas del portal (401, 403, CSRF y aislamiento).
- **Contra Neon** (`npm run dev` + un script con peticiones HTTP reales, 46 comprobaciones):

  | Prueba | Resultado |
  |---|---|
  | Dos clientes canjean la última unidad al mismo tiempo (5 rondas) | Siempre `[201, 409]`, stock 0, mensaje "Esta recompensa está agotada." |
  | El mismo cliente canjea dos veces a la vez sin saldo para ambas | `[201, 409]` "Te faltan 288 puntos", saldo 1,112 → 412, nunca negativo |
  | Generar acceso | Cuenta `active`, debe cambiar, hash bcrypt; la temporal no está en la base |
  | Primer ingreso | Canjear → 403; `/portal` manda a cambiar contraseña; contraseña con su fecha de nacimiento → 400 |
  | Nivel, límite por cliente, recompensa inexistente | 409 "Necesitas nivel Oro…", 409 "Ya alcanzaste el límite…", 404 |
  | Cupón | `LEAL-XXXX-XXXX`; aplicar (aunque se escriba en minúsculas) → usado; aplicar otra vez → 409; cancelar un cupón usado → 409 |
  | Cancelar producto pendiente | +100 puntos, stock de vuelta, movimientos `canje` −100 y `devolucion` +100; cancelar otra vez → 409 |
  | Entregar | 200; cancelar entregado → 409; entregar otra vez → 409 |
  | Cupón vencido | Cancelar → 409 "no devuelve puntos"; aplicar → 409; el portal lo muestra "Vencido"; la sync lo guarda `expired` |
  | Aislamiento | A no ve los canjes de B; mandar `clientId` de B en el cuerpo no canjea para B; sesión de portal en el panel → 307/401; sesión de panel en el portal → 401 |
  | Bloqueo del portal | `[401, 401, 401, 401, 429, 429]` |
  | Restablecer acceso | La sesión anterior deja de servir; la nueva temporal pide cambio |
  | Sincronizar después de canjear | Canjes, movimientos de canje y cupones intactos; 0 cambios en puntos |
  | Invariantes en la base | 0 saldos negativos; todo canje tiene su movimiento; todo cancelado su devolución |
  | Recompensa inválida | Descuento de 150% → 400; cambiar el tipo → 409 |
  | Foto falsa (HTML con nombre `.png`) | 400 "La foto debe ser JPEG, PNG o WebP" |
  | Subir foto a Blob (almacén público) | 200; URL pública; en la base solo la URL; se descarga como `image/png` |
  | Reemplazar foto | La nueva responde 200 y la anterior se borra (404) |
  | Foto de más de 2 MB | 400 "La foto debe pesar 2 MB o menos" |
  | Pantallas del portal en el navegador | Inicio, recompensas (con la foto de Blob) y mis canjes se ven bien |

## Conceptos que aparecen

- **`SELECT ... FOR UPDATE`**: bloquea filas hasta el final de la transacción; otra transacción que
  pida las mismas filas espera.
- **Deadlock**: dos transacciones que se esperan una a la otra. Se evita bloqueando siempre en el
  mismo orden.
- **Todo o nada**: si cualquier paso falla (incluido un CHECK o un UNIQUE), `ROLLBACK` deshace todo.
- **Magic bytes**: los primeros bytes de un archivo dicen qué es (PNG empieza con `89 50 4E 47`). El
  nombre y el tipo que manda el navegador se pueden falsificar.
- **Aislamiento**: el servidor decide de quién son los datos por la sesión, nunca por lo que mande el
  navegador.
- **`overrides` de npm**: obliga a que una dependencia interna use la versión que elegimos.
