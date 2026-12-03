# Decisiones

Registro de decisiones y del porqué. Cuando algo es ambiguo se elige la opción más simple.

| Fecha | Fase | Decisión | Por qué |
|---|---|---|---|
| 2026-12-02 | 0 | Un solo proyecto Next.js (App Router) con carpetas por módulo en `src/modules/*`. | Un monolito modular se despliega fácil en Vercel y es fácil de explicar. |
| 2026-12-02 | 0 | Proyecto creado a mano (no con `create-next-app`): sin Tailwind ni ESLint por ahora. | Menos archivos y dependencias que explicar; CSS simple basta. |
| 2026-12-02 | 0 | TypeScript 6.x en lugar de 7.x. | TS 7 es la reescritura nativa y aún puede chocar con herramientas; 6.x es estable con Next. |
| 2026-12-02 | 0 | Driver `@neondatabase/serverless` con `Pool` (WebSocket) + `drizzle-orm/neon-serverless`. | El driver HTTP no soporta transacciones interactivas, y el canje las necesita. |
| 2026-12-02 | 0 | Variables de entorno en `drizzle.config.ts` con `process.loadEnvFile()` de Node. | Evita agregar `dotenv`. |
| 2026-12-02 | 0 | `bcryptjs` y `@vercel/blob` se instalan en la fase donde se usan (2 y 7). | Cada dependencia entra cuando hay código que la explica. |
| 2026-12-02 | 0 | Estados en inglés en la base, en español en la interfaz. Tipos de movimiento en español (`pago`, `reembolso`, `bono_orden_entregada`, `canje`, `devolucion`). | Los tipos de movimiento salen tal cual en `/api/fidelizacion/clientes/{id}`. |
| 2026-12-02 | 0 | El esquema se transcribe de `Prueba Tecnica.png` a `docs/schema.dbml` en la fase 1. | El prompt pide `schema.dbml` y solo existía la imagen. |
| 2026-12-02 | 1 | `docs/schema.dbml` transcrito de la imagen sin cambiar tablas ni columnas. Solo se agregaron valores por defecto, índices en llaves foráneas y CHECK. | El prompt pide que las migraciones coincidan con el diagrama. |
| 2026-12-02 | 1 | CHECK solo en tablas propias; las de la fuente (`clients`, `orders`, `payments`) no restringen estados ni montos. | La fuente puede traer estados no documentados ("cualquier otro estado no genera puntos"); validarlos es trabajo del código (Zod), no de la base. |
| 2026-12-02 | 1 | `payments.order_id` conserva su FK y se guarda `null` cuando el pedido no existe. | Se vio en datos reales `metadata.order_id = 4243` con pedidos hasta 3047. Ninguna regla de puntos usa `order_id`. |
| 2026-12-02 | 1 | `point_movements`: CHECK de signo por tipo y nunca 0 puntos. Un pago menor a $10 MXN no genera movimiento. | Evita historial con ruido y detecta errores de signo. |
| 2026-12-02 | 1 | Estados: `portal_accounts` `no_access`/`active`; `rewards.type` `product`/`discount`; `discount_type` `percentage`/`fixed`; cupón `active`/`used`/`expired`/`cancelled`; `sync_runs` `running`/`success`/`partial`/`failed`. | Valores cortos en inglés en la base; en pantalla se traducen. |
| 2026-12-02 | 1 | `sessions.id` y `api_tokens.token_hash` son el SHA-256 en hex (64 caracteres) del token. | El token es aleatorio de alta entropía, así que SHA-256 basta (bcrypt es para contraseñas). |
| 2026-12-02 | 1 | Seed en TypeScript ejecutado directo con Node 24 (`node src/db/seed.ts`), con imports `.ts` relativos. | Evita agregar `tsx`. Requiere `allowImportingTsExtensions` en `tsconfig.json`. |
| 2026-12-02 | 1 | El seed asigna permisos por defecto solo al crear cada rol; al Administrador siempre le asegura todos. | Volver a correr el seed no pisa lo que el administrador editó. |
| 2026-12-02 | 2 | Lecturas en páginas de servidor protegidas con `requerirPermiso()`; cambios de datos en rutas `/api/*` protegidas con `conPermiso()`. | Las rutas devuelven 401/403 reales y se pueden probar con `curl`; las acciones de servidor (Server Actions) siempre responden 200. |
| 2026-12-02 | 2 | `forbidden()` de Next con `experimental.authInterrupts`. | Una página sin permiso responde 403 de verdad. Es experimental, pero es una sola línea; si falla, se cambia por una página de "sin permiso". |
| 2026-12-02 | 2 | Sesión con expiración absoluta de 8 h; cookies separadas `sesion_panel` y `sesion_portal`. | Simple de explicar; una sesión del panel nunca sirve en el portal. |
| 2026-12-02 | 2 | Bloqueo: 5 fallos seguidos en 15 min bloquean el correo 15 min, registrado en `login_attempts` (para panel y portal). | Un solo mecanismo para los dos tipos de cuenta. Las columnas `failed_attempts`/`locked_until` de `portal_accounts` se revisan en la fase 7. |
| 2026-12-02 | 2 | Mismo mensaje para correo inexistente, contraseña incorrecta y usuario desactivado, y bcrypt contra un hash de relleno cuando el correo no existe. | No revelar qué correos están registrados (ni por el mensaje ni por el tiempo de respuesta). |
| 2026-12-02 | 2 | Protección CSRF: cookie `sameSite=lax` y revisión del header `Origin` en peticiones que cambian datos. | Sin tokens CSRF extra ni librerías. |
| 2026-12-02 | 2 | Primer administrador con `npm run db:crear-admin`: contraseña temporal aleatoria mostrada una vez y cambio obligatorio al entrar. | No hay contraseñas fijas en el código ni en el seed. |
| 2026-12-02 | 2 | Reglas de contraseña nueva: mínimo 10 caracteres, letras y números, máximo 72 bytes, sin correo, nombre ni fecha de nacimiento (comparando sin acentos), y fuera de una lista de comunes. | El PDF prohíbe contraseñas predecibles; 72 bytes es el límite de bcrypt. |
| 2026-12-02 | 2 | Variables de entorno validadas una por una (`leerVariable("X")`) en lugar de las cuatro juntas. | Con las cuatro juntas, faltar `BLOB_READ_WRITE_TOKEN` (que se usa hasta la fase 7) tumbaba el login. |
| 2026-12-02 | 3 | "Administrador" = usuario **activo** con el rol "Administrador". La regla del último administrador también bloquea **cambiarle el rol**, no solo desactivarlo. | Cambiarle el rol dejaría al sistema sin administradores igual que desactivarlo. |
| 2026-12-02 | 3 | Nadie puede desactivar su propia cuenta. | Evita quedarse fuera por accidente; otro administrador puede hacerlo. |
| 2026-12-02 | 3 | Las dos reglas ("último administrador" y "último rol con gestionar roles") se revisan dentro de una transacción con `SELECT ... FOR UPDATE` sobre una fila fija (el rol Administrador / el permiso `gestionar_roles`). | Sin el bloqueo, dos cambios simultáneos podrían pasar la regla a la vez y dejar el sistema sin administradores. |
| 2026-12-02 | 3 | Los roles iniciales (`is_system`) no se pueden renombrar; sus permisos sí se editan. | El sistema identifica al Administrador por su nombre. |
| 2026-12-02 | 3 | No hay borrado de roles ni de usuarios: los usuarios se desactivan y los tokens se revocan (la fila queda como historial). | El PDF pide desactivar, no borrar; borrar rompería referencias en `audit_log`, `api_tokens` y `role_permissions`. |
| 2026-12-02 | 3 | Al editar permisos de un rol solo se borran/insertan las diferencias. | Los permisos que se quedan conservan quién y cuándo los asignó. |
| 2026-12-02 | 3 | El administrador puede **restablecer** la contraseña de un usuario interno: nueva temporal (mostrada una vez), cambio obligatorio y sesiones cerradas. | Sin esto, un usuario que olvida su contraseña queda bloqueado para siempre. |
| 2026-12-02 | 3 | Tokens de API con prefijo `leal_` + 32 bytes aleatorios; se guarda su SHA-256. | El prefijo permite reconocer un token filtrado (por ejemplo en un log o en GitHub). |
| 2026-12-02 | 3 | `conPermiso` atrapa los errores del handler: `ErrorDeNegocio` → su código y mensaje; violación de UNIQUE → 409; cualquier otro → 500 sin detalles. | Un solo lugar para el manejo de errores de todas las rutas. |
| 2026-12-02 | 4 | Antes de escribir código se descargó la fuente completa con la API key y se analizó registro por registro. Los hallazgos están en `docs/inconsistencias.md`. | El prompt pide no suponer nada de la fuente sin una respuesta real. |
| 2026-12-02 | 4 | Primero se descarga todo y se valida; después se escribe en **una sola transacción**. | Si la descarga falla a la mitad, la base queda como estaba: nunca medio actualizada. |
| 2026-12-02 | 4 | Los tres recursos se descargan en paralelo; cada uno pagina en orden. | fakeapi.dev tarda de 0.6 a 1.7 s por página: en serie una corrida tardó 65–128 s; en paralelo, 19–24 s. Son 76 requests por corrida, lejos del límite de 1,000/h. |
| 2026-12-02 | 4 | Upserts con `ON CONFLICT DO UPDATE ... WHERE (columnas) IS DISTINCT FROM (nuevas)`. | Idempotente: una segunda corrida sin cambios en la fuente no escribe ninguna fila (verificado: 0). |
| 2026-12-02 | 4 | La sincronización nunca borra. Si un registro desaparece de la fuente, se queda en la base. | Borrar clientes rompería canjes, cupones y movimientos de puntos ya registrados. |
| 2026-12-02 | 4 | Se guardan también los pedidos y pagos posteriores al corte y los clientes creados después de él. | El corte es una regla de puntos (fase 5), no de almacenamiento; así el filtro vive en un solo lugar. |
| 2026-12-02 | 4 | `payments.order_id = null` si el pedido no existe o es de otro cliente. | En la fuente ocurre en 3,475 de 3,475 pagos; guardar ese vínculo sería falso. Ninguna regla de puntos lo usa. |
| 2026-12-02 | 4 | Los registros que no se pueden leer (id, cliente o fecha inválidos) se descartan y se cuentan con su motivo en `sync_runs.summary`, con hasta 20 ejemplos. | Una corrida no se cae por un registro malo, y queda constancia de qué se ignoró. |
| 2026-12-02 | 4 | Correos de clientes en minúsculas. | El portal (fase 7) busca la cuenta por correo; así no importa cómo lo escriba el cliente. |
| 2026-12-02 | 4 | Cada cliente nuevo recibe su fila en `portal_accounts` con `status = 'no_access'`. | El administrador después solo genera la contraseña (fase 7); no hay que crear la cuenta aparte. |
| 2026-12-02 | 4 | **Cambio de esquema**: índice único parcial `sync_runs_una_en_curso` (`status` donde `status = 'running'`), migración `0001`. Actualizado en `schema.dbml`. | Es el candado: Postgres rechaza una segunda corrida "running" y la ruta responde 409. Funciona aunque las dos corridas lleguen a la vez a funciones distintas de Vercel. |
| 2026-12-02 | 4 | Una corrida `running` de más de 10 min se marca `failed` antes de empezar otra. | Si Vercel corta la función a los 300 s, la fila quedaría "running" para siempre y bloquearía el candado. |
| 2026-12-02 | 4 | Límite de 200 s para descargar; `maxDuration = 300` en las dos rutas. | Deja ~100 s para escribir y cerrar la corrida dentro del máximo de Vercel Hobby. |
| 2026-12-02 | 4 | Reintentos: 429 espera `Retry-After` o `X-RateLimit-Reset` (máximo 60 s; si es más, falla con mensaje claro); 5xx y errores de red con backoff 1 s, 2 s, 4 s, 8 s; otros 4xx no se reintentan. Timeout de 20 s por request. | Esperar una hora a que se libere el límite no cabe en una función de 300 s. |
| 2026-12-02 | 4 | Cron diario `0 12 * * *` (6:00 en México) en `vercel.json`, con `GET` y `Authorization: Bearer CRON_SECRET` comparado en tiempo constante. | Vercel Hobby solo permite un cron al día y así lo envía Vercel. La comparación en tiempo constante no revela cuántos caracteres coinciden. |
| 2026-12-02 | 4 | En `sync_runs.summary` de una corrida fallida solo se guardan mensajes propios; el error completo va a los logs del servidor. | Un mensaje de error de `fetch` podría incluir encabezados; la API key nunca debe quedar en la base ni en la pantalla. |
| 2026-12-02 | 4 | No se usa el estado `partial`: una corrida es `success` o `failed`. | Con escritura en una sola transacción no existe un resultado a medias. |
